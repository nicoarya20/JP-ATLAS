/**
 * "Pilah dengan AI" (`POST /api/app/events/:id/outcomes/extract`, 05-events #8 #9): sorts the
 * saved minutes into outcome drafts. Its own module because its failures have their own shape:
 * AI unavailable 502, AI off 503, too many calls 429 with `Retry-After`, empty minutes 400.
 */
import { Elysia } from 'elysia';
import { AiQuotaError } from '../ai/ai.quota';
import { aiFailureResponse, aiQuotaResponse, aiRateLimitedResponse } from '../ai/ai.respond';
import { requestEventClock } from '../event/events.clock';
import { extractEventOutcomes } from '../event/outcomes.extract.service';
import { fail } from '../pm/respond';
import { toPrincipal } from '../project/membership.query';
import { IdParam } from './app-common';
import { appContext } from './app-context';
import { ExtractBody } from './app-events.outcomes.schema';

type StatusFn = (http: number, body: unknown) => unknown;

export const eventOutcomesExtractApi = new Elysia()
  .use(appContext)
  /**
   * Replaces the open drafts with what the AI found: `{ items, note }`. `baseUpdatedAt` is the
   * minutes' version the caller loaded; a newer save answers 409 `NOTE_CONFLICT`.
   */
  .post(
    '/:id/outcomes/extract',
    async ({ actor, body, params, set, status, getLocale }) => {
      let r: Awaited<ReturnType<typeof extractEventOutcomes>>;
      try {
        r = await extractEventOutcomes(
          toPrincipal(actor),
          { eventId: params.id, baseUpdatedAt: body.baseUpdatedAt },
          requestEventClock(),
        );
      } catch (e) {
        if (!(e instanceof AiQuotaError)) throw e;
        const q = aiQuotaResponse(e);
        return (status as StatusFn)(q.http, q.body);
      }
      if (r.ok) return r.value;
      if (r.kind === 'refused') return fail(status, r.code, r.error ? { error: r.error } : {});
      const res =
        r.kind === 'rate'
          ? aiRateLimitedResponse(r.retryAfterSeconds, await getLocale())
          : aiFailureResponse(r.reason, await getLocale());
      if (res.headers) Object.assign(set.headers, res.headers);
      return (status as StatusFn)(res.http, res.body);
    },
    { params: IdParam, body: ExtractBody },
  );
