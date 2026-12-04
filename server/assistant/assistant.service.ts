/** Runs one admitted assistant turn: plan, read tools, streamed answer, links and persistence. */
import type { Principal } from '../access/types';
import { getAiPolicy } from '../ai/ai.policy.repo';
import { AiQuotaError } from '../ai/ai.quota';
import { AI_QUOTA_CODE } from '../ai/ai.respond';
import { type AiCallCtx, AiNotConfiguredError, runStream, runTool } from '../ai/ai.run';
import { AiUnavailableError } from '../ai/ai.types';
import { homeNow } from '../home/home.now';
import { tServer } from '../i18n/translate';
import { DEFAULT_LOCALE, type Locale } from '../locale';
import { logger } from '../logger';
import {
  createConversation,
  getOwnConversation,
  insertMessage,
  recentHistory,
  touchConversation,
} from './assistant.conversations.repo';
import { type AssistantLink, type AssistantSseEvent, formatSse } from './assistant.dto';
import { type AssistantFact, lineTail, resolveLinks, splitPending } from './assistant.links';
import { buildPlanCall, parsePlan } from './assistant.plan';
import {
  type AssistantContext,
  buildAnswerRequest,
  HISTORY_MAX_MESSAGES,
} from './assistant.prompt';
import { runAssistantTools } from './assistant.tools';
import type { AssistantToolCall } from './assistant.tools.defs';
import { attachTurnConversation, finishTurn, type TurnOutcome } from './assistant.turn';

/** Shown when the model produced no text at all (e.g. a reasoning model that spent its whole budget); Indonesian source. */
export const EMPTY_ANSWER_MESSAGE = tServer(DEFAULT_LOCALE, 'assistant').server.emptyAnswer;

const messagesFor = (locale: Locale) => tServer(locale, 'assistant').server;

/** Everything a turn needs; the caller already admitted the turn and checked conversation ownership. */
export type ReplyArgs = {
  principal: Principal;
  userId: string;
  turnId: string;
  conversationId: string | null;
  text: string;
  /** Aborts when the HTTP client goes away. */
  signal: AbortSignal;
  /** The reader's language: errors and the model's answer follow it. */
  locale?: Locale;
  /** Display name of the asker, told to the model in the KONTEKS block. */
  userName?: string;
  /** Clock of the turn; tests inject it. */
  now?: Date;
};

/** Turns failures into the SSE error shown to the user (reader's language, actionable, no internals). */
function errorEvent(err: unknown, locale: Locale): AssistantSseEvent {
  const MESSAGES = messagesFor(locale);
  if (err instanceof AiQuotaError) {
    return { event: 'error', data: { code: AI_QUOTA_CODE, error: MESSAGES.quota } };
  }
  if (err instanceof AiNotConfiguredError || err instanceof AiUnavailableError) {
    return { event: 'error', data: { code: 'AI_UNAVAILABLE', error: MESSAGES.unavailable } };
  }
  logger.error({ err }, 'assistant turn failed');
  return { event: 'error', data: { code: 'ASSISTANT_FAILED', error: MESSAGES.internal } };
}

type TurnState = {
  conversationId: string | null;
  text: string;
  tools: string[];
  links: AssistantLink[];
  status: 'ok' | 'error' | 'aborted';
  terminal: AssistantSseEvent | null;
};

/** Who asks and when, from the server's clock and the team zone (never the browser's). */
function contextOf(a: ReplyArgs): AssistantContext {
  const now = homeNow(a.now ?? new Date(), undefined, a.locale ?? DEFAULT_LOCALE);
  return {
    today: now.today,
    dateLabel: now.dateLabel,
    timeZone: now.timeZone,
    userName: a.userName ?? '',
    userId: a.userId,
  };
}

/** A stored tool entry: the name, plus the planner's args as JSON when it chose any (no migration: `tools` is jsonb text). */
const toolLabel = (c: AssistantToolCall): string =>
  Object.keys(c.args).length > 0 ? `${c.name} ${JSON.stringify(c.args)}` : c.name;

/** Plans, runs tools and streams the answer, pushing events through `send`; mutates `state`. */
async function answer(
  a: ReplyArgs,
  state: TurnState,
  send: (e: AssistantSseEvent) => void,
): Promise<void> {
  const ctx: AiCallCtx = {
    feature: 'assistant',
    userId: a.userId,
    source: 'assistant',
    turnId: a.turnId,
  };
  const existing = a.conversationId ? await getOwnConversation(a.userId, a.conversationId) : null;
  if (a.conversationId && !existing) {
    state.status = 'error';
    state.terminal = {
      event: 'error',
      data: { code: 'NOT_FOUND', error: messagesFor(a.locale ?? DEFAULT_LOCALE).notFound },
    };
    return;
  }
  const history = existing ? await recentHistory(existing.id, HISTORY_MAX_MESSAGES) : [];
  const conv = existing ?? (await createConversation(a.userId, a.text));
  state.conversationId = conv.id;
  await insertMessage({ conversationId: conv.id, role: 'user', text: a.text });
  await attachTurnConversation(a.turnId, conv.id);
  send({ event: 'meta', data: { conversationId: conv.id, turnId: a.turnId } });

  const plan = await runTool(ctx, buildPlanCall(a.text, contextOf(a)));
  const calls = parsePlan(plan.value);
  const run = await runAssistantTools(a.principal, calls, a.now);
  state.tools = calls.map(toolLabel);
  const policy = await getAiPolicy();
  const req = buildAnswerRequest({
    tone: policy.assistantTone,
    facts: run.sets,
    history: history.map((m) => ({ role: m.role, content: m.content })),
    question: a.text,
    locale: a.locale,
    context: contextOf(a),
  });

  const links = new Map<string, AssistantLink>();
  let deltas = 0;
  let pending = '';
  let sentTail = '';
  const emit = (raw: string, facts: AssistantFact[]) => {
    if (!raw) return;
    const r = resolveLinks(raw, facts, sentTail);
    for (const l of r.links) links.set(`${l.kind}:${l.id}`, l);
    state.links = [...links.values()];
    if (!r.text) return;
    sentTail = lineTail(sentTail, r.text);
    state.text += r.text;
    send({ event: 'delta', data: { text: r.text } });
  };
  try {
    for await (const ev of runStream(ctx, req, { signal: a.signal })) {
      if (ev.type !== 'delta' || !ev.text) continue;
      deltas += 1;
      const [ready, rest] = splitPending(pending + ev.text);
      pending = rest;
      emit(ready, run.facts);
    }
  } catch (err) {
    // A held partial line was already generated: keep it in the stored text instead of losing it.
    emit(pending, run.facts);
    throw err;
  }
  emit(pending, run.facts);
  if (a.signal.aborted) {
    state.status = 'aborted';
    return;
  }
  if (deltas === 0 || !state.text.trim()) {
    state.status = 'error';
    state.terminal = {
      event: 'error',
      data: {
        code: 'AI_EMPTY_ANSWER',
        error: messagesFor(a.locale ?? DEFAULT_LOCALE).emptyAnswer,
      },
    };
    return;
  }
  if (links.size > 0) send({ event: 'links', data: state.links });
  state.terminal = { event: 'done', data: {} };
}

/** Stores the assistant message and closes the turn; failures are logged, never thrown. */
async function persist(a: ReplyArgs, s: TurnState): Promise<void> {
  const outcome: TurnOutcome = s.status === 'ok' ? 'ok' : s.status;
  try {
    if (s.conversationId) {
      await insertMessage({
        conversationId: s.conversationId,
        role: 'assistant',
        text: s.text,
        status: s.status,
        tools: s.tools,
        links: s.links.length > 0 ? s.links : null,
      });
      await touchConversation(s.conversationId);
    }
  } catch (err) {
    logger.error({ err, turnId: a.turnId }, 'assistant message could not be stored');
  }
  try {
    await finishTurn(a.turnId, outcome);
  } catch (err) {
    logger.error({ err, turnId: a.turnId }, 'assistant turn could not be closed');
  }
}

/**
 * Streams the SSE events of one admitted turn as bytes. The assistant message is stored (and the
 * turn closed) before the terminal `done`/`error` event, so a client that saw it can reload the
 * conversation. A client abort stores the partial text as 'aborted' and closes quietly.
 */
export function streamAssistantReply(a: ReplyArgs): ReadableStream<Uint8Array> {
  const abort = new AbortController();
  const onAbort = () => abort.abort();
  if (a.signal.aborted) abort.abort();
  else a.signal.addEventListener('abort', onAbort, { once: true });
  const enc = new TextEncoder();
  let open = true;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (e: AssistantSseEvent) => {
        if (open) controller.enqueue(enc.encode(formatSse(e)));
      };
      const run = async () => {
        const state: TurnState = {
          conversationId: null,
          text: '',
          tools: [],
          links: [],
          status: 'ok',
          terminal: null,
        };
        try {
          await answer({ ...a, signal: abort.signal }, state, send);
        } catch (err) {
          if (abort.signal.aborted) state.status = 'aborted';
          else {
            state.status = 'error';
            state.terminal = errorEvent(err, a.locale ?? DEFAULT_LOCALE);
          }
        }
        await persist(a, state);
        a.signal.removeEventListener('abort', onAbort);
        if (state.terminal) send(state.terminal);
        if (open) controller.close();
        open = false;
      };
      void run().catch((err) => logger.error({ err, turnId: a.turnId }, 'assistant stream failed'));
    },
    cancel() {
      open = false;
      abort.abort();
    },
  });
}
