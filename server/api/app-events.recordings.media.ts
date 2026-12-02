/**
 * Playback and speaker names of a recording (`/api/app/events/:id/note/recordings/:sourceId/...`).
 * The audio is streamed by us with HTTP Range so the browser can seek; see `event/note-recordings.media.ts`.
 */
import { Elysia, t } from 'elysia';
import { getSpeakers, openRecordingAudio, renameSpeakers } from '../event/note-recordings.media';
import { toPrincipal } from '../project/membership.query';
import { appContext } from './app-context';

const SourceParams = t.Object({
  id: t.String({ minLength: 1 }),
  sourceId: t.String({ minLength: 1 }),
});

type Set = { headers: Record<string, string | number | undefined> };
type StatusFn = (http: number, body: unknown) => unknown;

export const eventRecordingsMediaApi = new Elysia()
  .use(appContext)
  /** The audio: 200 whole, 206 for one `Range`, 416 when the range is outside the file. */
  .get(
    '/:id/note/recordings/:sourceId/audio',
    async ({ actor, params, request, set, status }) => {
      const r = await openRecordingAudio(
        toPrincipal(actor),
        params.id,
        params.sourceId,
        request.headers.get('range'),
      );
      if (!r.ok) {
        Object.assign((set as Set).headers, r.headers);
        return (status as StatusFn)(r.http, r.body);
      }
      const v = r.value;
      const headers: Record<string, string> = {
        'Content-Type': v.mime,
        'Content-Length': String(v.length),
        'Accept-Ranges': 'bytes',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      };
      if (v.contentRange) headers['Content-Range'] = v.contentRange;
      return new Response(v.stream, { status: v.http, headers });
    },
    { params: SourceParams },
  )
  /** Who said what in one separated recording: `{ speakers: { utterances, names, count } }`. */
  .get(
    '/:id/note/recordings/:sourceId/speakers',
    async ({ actor, params, set, status }) => {
      const r = await getSpeakers(toPrincipal(actor), params.id, params.sourceId);
      if (r.ok) return r.value;
      Object.assign((set as Set).headers, r.headers);
      return (status as StatusFn)(r.http, r.body);
    },
    { params: SourceParams },
  )
  /** Names of the speakers: `{ names: { "1": "Budi", "2": "" } }`; an empty name removes it. */
  .put(
    '/:id/note/recordings/:sourceId/speakers',
    async ({ actor, body, params, set, status }) => {
      const r = await renameSpeakers(toPrincipal(actor), params.id, params.sourceId, body.names);
      if (r.ok) return r.value;
      Object.assign((set as Set).headers, r.headers);
      return (status as StatusFn)(r.http, r.body);
    },
    { params: SourceParams, body: t.Object({ names: t.Record(t.String(), t.String()) }) },
  );
