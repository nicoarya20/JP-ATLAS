/**
 * Live meeting recording ("Rekam rapat", `/api/app/events/:id/note/recordings/live*`), mounted in
 * `eventsApi`. Thin: the rules live in `event/note-live.service.ts`. Pieces are multipart (turned
 * into text one by one), parts are raw bodies (joined into one file at finish). Session only: the
 * recordings deny pattern in `api-keys/scopes.pm.ts` covers every path here.
 */
import { Elysia, t } from 'elysia';
import { LIVE_MAX_SEQ } from '../event/note-live.dto';
import { finishLive, putPart, putPiece, startLive } from '../event/note-live.service';
import type { Result } from '../event/note-sources.access';
import { toPrincipal } from '../project/membership.query';
import { appContext } from './app-context';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_ACCEPTED = 202;
const HTTP_NO_CONTENT = 204;

const Params = t.Object({ id: t.String({ minLength: 1 }) });
const ChunkParams = t.Object({
  id: t.String({ minLength: 1 }),
  sourceId: t.String({ minLength: 1 }),
  seq: t.Numeric({ minimum: 0, maximum: LIVE_MAX_SEQ, multipleOf: 1 }),
});
const SourceParams = t.Object({
  id: t.String({ minLength: 1 }),
  sourceId: t.String({ minLength: 1 }),
});
const Count = t.Integer({ minimum: 0, maximum: LIVE_MAX_SEQ + 1 });

type Set = { headers: Record<string, string | number | undefined> };
type StatusFn = (http: number, body: unknown) => unknown;

/** Success value, or the failure through `status` (with `Retry-After` when present). */
function answer<T>(r: Result<T>, status: StatusFn, set: Set, ok: (v: T) => unknown): unknown {
  if (r.ok) return ok(r.value);
  Object.assign(set.headers, r.headers);
  return status(r.http, r.body);
}

export const eventRecordingsLiveApi = new Elysia()
  .use(appContext)
  /** Start a live recording, or resume the caller's open one (200). */
  .post(
    '/:id/note/recordings/live',
    async ({ actor, body, params, set, status }) => {
      const r = await startLive(toPrincipal(actor), params.id, body);
      return answer(r, status as StatusFn, set as Set, (v) =>
        status(v.resumed ? HTTP_OK : HTTP_CREATED, { source: v.source }),
      );
    },
    { params: Params, body: t.Object({ consent: t.Optional(t.Boolean()), mime: t.String() }) },
  )
  /** One piece for speech-to-text (multipart `file`, `startMs`); a repeat answers 200. */
  .put(
    '/:id/note/recordings/:sourceId/live/pieces/:seq',
    async ({ actor, body, params, set, status }) => {
      const p = toPrincipal(actor);
      const r = await putPiece(p, params.id, params.sourceId, params.seq, body.file, body.startMs);
      return answer(r, status as StatusFn, set as Set, (v) =>
        status(v.created ? HTTP_ACCEPTED : HTTP_OK, { seq: v.seq }),
      );
    },
    {
      params: ChunkParams,
      body: t.Object({ file: t.Optional(t.File()), startMs: t.Optional(t.String()) }),
    },
  )
  /** One part of the continuous recording (raw `audio/webm` or `audio/mp4` body). */
  .put(
    '/:id/note/recordings/:sourceId/live/parts/:seq',
    async ({ actor, params, request, set, status }) => {
      const body = {
        declaredBytes: Number(request.headers.get('content-length') ?? 0) || 0,
        read: async () => (request.body ? request.arrayBuffer() : null),
      };
      const r = await putPart(toPrincipal(actor), params.id, params.sourceId, params.seq, body);
      return answer(r, status as StatusFn, set as Set, () => status(HTTP_NO_CONTENT, undefined));
    },
    { params: ChunkParams, parse: 'none' },
  )
  /** Stop: 409 CHUNKS_MISSING lists what to resend; otherwise 202 while the result is assembled. */
  .post(
    '/:id/note/recordings/:sourceId/live/finish',
    async ({ actor, body, params, set, status }) => {
      const r = await finishLive(toPrincipal(actor), params.id, params.sourceId, body);
      return answer(r, status as StatusFn, set as Set, (v) => status(HTTP_ACCEPTED, v));
    },
    {
      params: SourceParams,
      body: t.Object({
        pieces: Count,
        parts: Count,
        durationSeconds: t.Number({ minimum: 0 }),
        acceptGaps: t.Optional(t.Boolean()),
      }),
    },
  );
