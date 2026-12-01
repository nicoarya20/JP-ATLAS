/**
 * Meeting minutes → outcomes (05-events #8 #9 #18). It writes nothing: it asks the provider to sort
 * the minutes into tasks, decisions, information and questions, then validates the answer so that
 * people and dates are matched by code, never guessed. Rate limiting is the caller's job
 * (`checkMeetingAiRate`). Logs carry ids, counts, latency and tokens only: never the minutes, the
 * outcomes or a provider message.
 */
import { logger } from '../logger';
import { AiUnavailableError, type AiUsage } from './ai.client';
import { logProviderFailure } from './ai.failure-log';
import { resolveAi } from './ai.resolve';
import { AiNotConfiguredError, runTool } from './ai.run';
import {
  MEETING_OUTCOMES_TIMEOUT_MS,
  MEETING_NOTE_TEXT_MAX,
  MEETING_OUTCOMES_MAX_TOKENS,
  MEETING_PEOPLE_MAX,
} from './meeting.limits';
import { buildOutcomesPrompt, OUTCOMES_TOOL } from './meeting-outcomes.prompt';
import { type OutcomeDraft, parseOutcomesOutput } from './meeting-outcomes.schema';
import type { MeetingAiLogContext } from './meeting-photo.service';

export type ExtractInput = {
  noteText: string;
  eventTitle: string;
  /** `YYYY-MM-DD` in the team zone; "besok" and "Jumat" count from this day. */
  meetingDate: string;
  /** `YYYY-MM-DD` from the server. */
  today: string;
  /** Participants and project members; `present` marks who attended. */
  people: readonly { id: string; name: string; present: boolean }[];
};

export type ExtractFailure = 'disabled' | 'unavailable' | 'empty' | 'too_long';
export type ExtractResult =
  | { ok: true; items: OutcomeDraft[] }
  | { ok: false; reason: ExtractFailure };

/** Sorts the minutes into outcome proposals; see `ExtractResult` for the answers. */
export async function extractOutcomes(
  input: ExtractInput,
  ctx: MeetingAiLogContext = {},
): Promise<ExtractResult> {
  const noteText = input.noteText.trim();
  if (!noteText) return { ok: false, reason: 'empty' };
  if (noteText.length > MEETING_NOTE_TEXT_MAX) return { ok: false, reason: 'too_long' };
  const cfg = await resolveAi('meeting_outcomes');
  if (!cfg) return { ok: false, reason: 'disabled' };

  const people = input.people.slice(0, MEETING_PEOPLE_MAX);
  const prompt = buildOutcomesPrompt({
    noteText,
    eventTitle: input.eventTitle,
    meetingDate: input.meetingDate,
    people,
  });
  const started = performance.now();
  const log = { ...ctx, length: noteText.length, people: people.length };
  const latency = () => Math.round(performance.now() - started);
  const spent: { usage?: AiUsage } = {};
  try {
    const run = await runTool(
      { feature: 'meeting_outcomes', userId: ctx.userId ?? null, source: 'feature' },
      { ...prompt, tool: OUTCOMES_TOOL },
      { timeoutMs: MEETING_OUTCOMES_TIMEOUT_MS, maxTokens: MEETING_OUTCOMES_MAX_TOKENS },
    );
    const answer = run.value;
    spent.usage = run.usage ?? undefined;
    const items = parseOutcomesOutput(answer, {
      noteText,
      meetingDate: input.meetingDate,
      today: input.today,
      people,
    });
    const meta = { ...log, latencyMs: latency(), provider: cfg.provider, model: cfg.model };
    if (!items) {
      logger.warn({ ...meta, ...spent.usage, outcome: 'bad_output' }, 'meeting outcomes unusable');
      return { ok: false, reason: 'unavailable' };
    }
    logger.info(
      {
        ...meta,
        ...spent.usage,
        outcome: 'ok',
        items: items.length,
        tasks: items.filter((i) => i.kind === 'task').length,
        assigned: items.filter((i) => i.assigneeId !== null).length,
        dated: items.filter((i) => i.dueDate !== null).length,
      },
      'meeting outcomes extracted',
    );
    return { ok: true, items };
  } catch (e) {
    // The provider was removed between the availability check and the call.
    if (e instanceof AiNotConfiguredError) return { ok: false, reason: 'disabled' };
    if (!(e instanceof AiUnavailableError)) throw e;
    logProviderFailure(
      { ...log, latencyMs: latency(), ...spent.usage },
      e,
      cfg,
      'meeting outcomes provider unavailable',
    );
    return { ok: false, reason: 'unavailable' };
  }
}
