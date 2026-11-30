/**
 * "Pilah dengan AI" (`POST /api/app/events/:id/outcomes/extract`, 05-events #8 #9): sorts the
 * saved minutes into outcome drafts. Its own module because its failures have their own shape:
 * AI unavailable 502, AI off 503, too many calls 429 with `Retry-After`, empty minutes 400.
 */
import { Elysia } from 'elysia';
import { aiFailureResponse, aiRateLimitedResponse } from '../ai/ai.respond';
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
    async ({ actor, body, params, set, status }) => {
      const r = await extractEventOutcomes(
        toPrincipal(actor),
        { eventId: params.id, baseUpdatedAt: body.baseUpdatedAt },
        requestEventClock(),
      );
      if (r.ok) return r.value;
      if (r.kind === 'refused') return fail(status, r.code, r.error ? { error: r.error } : {});
      const res =
        r.kind === 'rate'
          ? aiRateLimitedResponse(r.retryAfterSeconds)
          : aiFailureResponse(r.reason);
      if (res.headers) Object.assign(set.headers, res.headers);
      return (status as StatusFn)(res.http, res.body);
    },
    { params: IdParam, body: ExtractBody },
  );
