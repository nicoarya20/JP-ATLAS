/**
 * Photos of the minutes (`/api/app/events/:id/note/photos*`), mounted inside `eventsApi` later.
 * Thin: the rules live in `event/note-sources.service.ts`. The text read from a photo is only
 * returned; the client saves it through `PUT /note`.
 */
import { Elysia, t } from 'elysia';
import {
  listPhotos,
  photoImage,
  type Result,
  removePhoto,
  retryPhoto,
  uploadPhoto,
} from '../event/note-sources.service';
import { toPrincipal } from '../project/membership.query';
import { appContext } from './app-context';

const Params = t.Object({ id: t.String({ minLength: 1 }) });
const SourceParams = t.Object({
  id: t.String({ minLength: 1 }),
  sourceId: t.String({ minLength: 1 }),
});
const IMAGE_CACHE_SECONDS = 300;

type Set = { headers: Record<string, string | number | undefined> };
type StatusFn = (http: number, body: unknown) => unknown;

/** Success value, or the failure through `status` (with `Retry-After` when present). */
function answer<T>(r: Result<T>, status: StatusFn, set: Set, ok: (v: T) => unknown): unknown {
  if (r.ok) return ok(r.value);
  Object.assign(set.headers, r.headers);
  return status(r.http, r.body);
}

export const eventPhotosApi = new Elysia()
  .use(appContext)
  /** Upload a photo (multipart `file`, JPEG/PNG/WEBP up to 3 MB) and read it into text. */
  .post(
    '/:id/note/photos',
    async ({ actor, body, params, set, status }) => {
      const r = await uploadPhoto(toPrincipal(actor), params.id, body.file);
      return answer(r, status as StatusFn, set as Set, (v) => status(201, v));
    },
    { params: Params, body: t.Object({ file: t.Optional(t.File()) }) },
  )
  /** Read a stored photo again after a failed or unsatisfying read. */
  .post(
    '/:id/note/photos/:sourceId/transcribe',
    async ({ actor, params, set, status }) => {
      const r = await retryPhoto(toPrincipal(actor), params.id, params.sourceId);
      return answer(r, status as StatusFn, set as Set, (v) => v);
    },
    { params: SourceParams },
  )
  .get(
    '/:id/note/photos',
    async ({ actor, params, set, status }) =>
      answer(
        await listPhotos(toPrincipal(actor), params.id),
        status as StatusFn,
        set as Set,
        (v) => v,
      ),
    { params: Params },
  )
  /** The raw photo, streamed through the API: the storage prefix is never public. */
  .get(
    '/:id/note/photos/:sourceId/image',
    async ({ actor, params, set, status }) => {
      const r = await photoImage(toPrincipal(actor), params.id, params.sourceId);
      return answer(
        r,
        status as StatusFn,
        set as Set,
        (v) =>
          new Response(v.stream, {
            headers: {
              'content-type': v.mime,
              'cache-control': `private, max-age=${IMAGE_CACHE_SECONDS}`,
              'x-content-type-options': 'nosniff',
              'content-disposition': 'inline',
            },
          }),
      );
    },
    { params: SourceParams },
  )
  .delete(
    '/:id/note/photos/:sourceId',
    async ({ actor, params, set, status }) => {
      const r = await removePhoto(toPrincipal(actor), params.id, params.sourceId);
      return answer(r, status as StatusFn, set as Set, () => status(204, undefined));
    },
    { params: SourceParams },
  );
