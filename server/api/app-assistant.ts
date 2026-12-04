/**
 * Assistant routes (`/api/app/assistant`): `GET /status` and `POST /messages`, which answers with a
 * server-sent event stream. Quota, availability, ownership and validation errors are plain JSON
 * sent before the stream starts. Session only: API keys are denied in `scopes.ts`.
 */
import { Elysia, t } from 'elysia';
import { AiQuotaError } from '../ai/ai.quota';
import { aiAvailable } from '../ai/ai.resolve';
import { aiQuotaResponse } from '../ai/ai.respond';
import { getOwnConversation } from '../assistant/assistant.conversations.repo';
import { ASSISTANT_MAX_TEXT, type AssistantStatus } from '../assistant/assistant.dto';
import { streamAssistantReply } from '../assistant/assistant.service';
import { admitTurn, assistantUsage } from '../assistant/assistant.turn';
import { tServer } from '../i18n/translate';
import { toPrincipal } from '../project/membership.query';
import { assistantConversationsApi } from './app-assistant.conversations';
import { appContext } from './app-context';

const HTTP_NOT_FOUND = 404;
const HTTP_UNAVAILABLE = 503;

const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache',
  // Tells nginx-style proxies not to buffer the stream.
  'X-Accel-Buffering': 'no',
} as const;

const SendBody = t.Object({
  conversationId: t.Optional(t.String({ minLength: 1 })),
  text: t.String({ minLength: 1, maxLength: ASSISTANT_MAX_TEXT }),
});

export const assistantApi = new Elysia({ prefix: '/assistant' })
  .use(appContext)
  .use(assistantConversationsApi)
  /** Whether the assistant is on and today's message limit of the caller's role. */
  .get('/status', async ({ actor }): Promise<AssistantStatus> => {
    const [enabled, usage] = await Promise.all([
      aiAvailable('assistant'),
      assistantUsage(actor.user.id, actor.role),
    ]);
    return {
      enabled,
      limit: usage.limit,
      used: usage.used,
      resetAt: usage.resetAt.toISOString(),
    };
  })
  /** Sends one message and streams the answer as SSE (`meta`, `delta`*, `links`?, `done` | `error`). */
  .post(
    '/messages',
    async ({ actor, body, request, status, getLocale }) => {
      const userId = actor.user.id;
      const locale = await getLocale();
      const msg = tServer(locale, 'assistant').server;
      if (body.conversationId && !(await getOwnConversation(userId, body.conversationId))) {
        return status(HTTP_NOT_FOUND, {
          error: msg.notFound,
          code: 'NOT_FOUND',
        });
      }
      if (!(await aiAvailable('assistant'))) {
        return status(HTTP_UNAVAILABLE, {
          error: msg.disabled,
          code: 'AI_DISABLED',
        });
      }
      let turnId: string;
      try {
        ({ turnId } = await admitTurn(userId, actor.role, body.conversationId ?? null));
      } catch (e) {
        if (!(e instanceof AiQuotaError)) throw e;
        const q = aiQuotaResponse(e);
        return status(q.http, q.body);
      }
      const stream = streamAssistantReply({
        principal: toPrincipal(actor),
        userId,
        turnId,
        conversationId: body.conversationId ?? null,
        text: body.text,
        signal: request.signal,
        locale,
        userName: actor.user.name,
      });
      return new Response(stream, { headers: SSE_HEADERS });
    },
    { body: SendBody },
  );
