/**
 * Client of the photos of the minutes (`/api/app/events/:id/note/photos*`, 05-events #7). An
 * upload or a retry answers the text read from the photo; the server keeps the photo but never
 * saves that text: the page inserts it into the editor and saves it through `PUT /note`. A failed
 * read keeps the photo too, so it comes back as a value carrying `source` ("Coba lagi").
 */
import type { NoteSourceView } from '@server/event/note-sources.dto';
import { getActiveLocale, NAMESPACES } from '~/i18n';
import { client } from './eden';
import { unwrapEvent } from './events-api';
import { redirectToSession } from './http';

export type { NoteSourceView };

export const photoKeys = {
  list: (eventId: string) => ['events', 'photos', eventId] as const,
};

/** Text read from a photo, or the refusal; `source` is set when the photo was kept anyway. */
export type PhotoReadResult =
  | { ok: true; source: NoteSourceView; text: string }
  | { ok: false; code: string; message: string; source: NoteSourceView | null };

export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const PHOTO_FALLBACK_ERROR = NAMESPACES.eventOutcomes.id.transport.photoFallback;

const pathId = (id: string) => encodeURIComponent(id);

type ErrorBody = { error?: unknown; code?: unknown; source?: unknown };
type EdenAnswer = {
  data: unknown;
  error: { status: unknown; value: unknown } | null;
};

/** `{ source, text }`, or the failure as a value; a 401 still leaves for the login page. */
function toReadResult(res: EdenAnswer): PhotoReadResult {
  if (!res.error) {
    const v = res.data as { source: NoteSourceView; text: string };
    return { ok: true, source: v.source, text: v.text };
  }
  if (res.error.status === 401) redirectToSession();
  const v = (res.error.value ?? {}) as ErrorBody;
  return {
    ok: false,
    code: typeof v.code === 'string' ? v.code : 'UNKNOWN',
    message:
      typeof v.error === 'string' && v.error
        ? v.error
        : NAMESPACES.eventOutcomes[getActiveLocale()].transport.photoFallback,
    source: (v.source as NoteSourceView | undefined) ?? null,
  };
}

/** Uploads a prepared photo and reads it into text. */
export async function uploadNotePhoto(eventId: string, file: File): Promise<PhotoReadResult> {
  return toReadResult(
    await client.api.app.events({ id: pathId(eventId) }).note.photos.post({ file }),
  );
}

/** Reads a kept photo again after a failed or unsatisfying read. */
export async function retryNotePhoto(eventId: string, sourceId: string): Promise<PhotoReadResult> {
  return toReadResult(
    await client.api.app
      .events({ id: pathId(eventId) })
      .note.photos({ sourceId: pathId(sourceId) })
      .transcribe.post(),
  );
}

/** Every photo of the event's minutes, newest first as the server orders them. */
export async function fetchNotePhotos(eventId: string): Promise<NoteSourceView[]> {
  const res = unwrapEvent(await client.api.app.events({ id: pathId(eventId) }).note.photos.get());
  return (res as { items: NoteSourceView[] }).items;
}

/** Deletes one photo permanently (the uploader or a manager of the event). */
export async function deleteNotePhoto(eventId: string, sourceId: string): Promise<void> {
  unwrapEvent(
    await client.api.app
      .events({ id: pathId(eventId) })
      .note.photos({ sourceId: pathId(sourceId) })
      .delete(),
  );
}
