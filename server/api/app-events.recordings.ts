/**
 * Recordings of the meeting (`/api/app/events/:id/note/recordings*`), mounted inside `eventsApi`.
 * Thin: the rules live in `event/note-recordings.service.ts`. Upload and retry answer 202 while the
 * speech-to-text runs in the background; the client polls the single-recording route.
 */
import { Elysia, t } from 'elysia';
import {
  getRecording,
  listRecordings,
  removeRecording,
  retryRecording,
  uploadRecording,
} from '../event/note-recordings.service';
import type { Result } from '../event/note-sources.access';
import { toPrincipal } from '../project/membership.query';
import { appContext } from './app-context';
import { eventRecordingsMediaApi } from './app-events.recordings.media';

const Params = t.Object({ id: t.String({ minLength: 1 }) });
const SourceParams = t.Object({
  id: t.String({ minLength: 1 }),
  sourceId: t.String({ minLength: 1 }),
});
const HTTP_ACCEPTED = 202;

type Set = { headers: Record<string, string | number | undefined> };
type StatusFn = (http: number, body: unknown) => unknown;

/** Success value, or the failure through `status` (with `Retry-After` when present). */
function answer<T>(r: Result<T>, status: StatusFn, set: Set, ok: (v: T) => unknown): unknown {
  if (r.ok) return ok(r.value);
  Object.assign(set.headers, r.headers);
  return status(r.http, r.body);
}

export const eventRecordingsApi = new Elysia()
  .use(appContext)
  .use(eventRecordingsMediaApi)
  /** Upload a recording (multipart `file`, MP3/M4A/WAV/WebM/OGG/FLAC up to 50 MB, and `consent=true`). */
  .post(
    '/:id/note/recordings',
    async ({ actor, body, params, set, status }) => {
      const r = await uploadRecording(toPrincipal(actor), params.id, body.file, body.consent);
      return answer(r, status as StatusFn, set as Set, (v) => status(HTTP_ACCEPTED, v));
    },
    {
      params: Params,
      body: t.Object({ file: t.Optional(t.File()), consent: t.Optional(t.String()) }),
    },
  )
  .get(
    '/:id/note/recordings',
    async ({ actor, params, set, status }) =>
      answer(
        await listRecordings(toPrincipal(actor), params.id),
        status as StatusFn,
        set as Set,
        (v) => v,
      ),
    { params: Params },
  )
  /** One recording; the client polls it while its status is `pending`. */
  .get(
    '/:id/note/recordings/:sourceId',
    async ({ actor, params, set, status }) =>
      answer(
        await getRecording(toPrincipal(actor), params.id, params.sourceId),
        status as StatusFn,
        set as Set,
        (v) => v,
      ),
    { params: SourceParams },
  )
  /** Transcribe the stored recording again after a failure or a stalled attempt. */
  .post(
    '/:id/note/recordings/:sourceId/transcribe',
    async ({ actor, params, set, status }) => {
      const r = await retryRecording(toPrincipal(actor), params.id, params.sourceId);
      return answer(r, status as StatusFn, set as Set, (v) => status(HTTP_ACCEPTED, v));
    },
    { params: SourceParams },
  )
  .delete(
    '/:id/note/recordings/:sourceId',
    async ({ actor, params, set, status }) => {
      const r = await removeRecording(toPrincipal(actor), params.id, params.sourceId);
      return answer(r, status as StatusFn, set as Set, () => status(204, undefined));
    },
    { params: SourceParams },
  );
