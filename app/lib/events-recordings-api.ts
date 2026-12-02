/**
 * Client of the recordings of the minutes (`/api/app/events/:id/note/recordings*`, 05-events #7b).
 * An upload or a retry answers 202 while the server transcribes in the background; the page polls
 * the single recording. The upload goes through XMLHttpRequest because `fetch` reports no progress.
 */
import type { RecordingSpeakerDetail, RecordingView } from '@server/event/note-recordings.dto';
import { getActiveLocale, NAMESPACES } from '~/i18n';
import { type ApiError, apiRequest, parseApiError, redirectToSession } from './http';

export type { RecordingSpeakerDetail, RecordingView };

export const recordingKeys = {
  list: (eventId: string) => ['events', 'recordings', eventId] as const,
  /** Utterances and names of one separated recording (`GET /:sid/speakers`). */
  speakers: (eventId: string, sid: string) =>
    ['events', 'recordings', eventId, sid, 'speakers'] as const,
};

export const RECORDING_ACCEPT = 'audio/*,.mp3,.m4a,.wav,.webm,.ogg,.flac';
/** Upload failures surface in the tab's language; they are raised from XHR callbacks, never during render. */
const failure = () => NAMESPACES.eventOutcomes[getActiveLocale()].transport;

const base = (eventId: string) => `/api/app/events/${encodeURIComponent(eventId)}/note/recordings`;
const one = (eventId: string, id: string) => `${base(eventId)}/${encodeURIComponent(id)}`;

/** Turns a failed XHR into the same `ApiError` that `fetch` failures produce. */
async function xhrError(xhr: XMLHttpRequest): Promise<ApiError> {
  const res = new Response(xhr.responseText, {
    status: xhr.status,
    headers: { 'x-request-id': xhr.getResponseHeader('x-request-id') ?? '' },
  });
  return parseApiError(res);
}

/** Sends the recording with the consent flag; `onProgress` gets 0..100. Resolves with the pending source. */
export function uploadNoteRecording(
  eventId: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<RecordingView> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', base(eventId));
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new Error(failure().network));
    xhr.ontimeout = () => reject(new Error(failure().timeout));
    xhr.onabort = () => reject(new Error(failure().abort));
    xhr.onload = async () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve((JSON.parse(xhr.responseText) as { source: RecordingView }).source);
        } catch {
          reject(new Error(failure().badResponse));
        }
        return;
      }
      try {
        const err = await xhrError(xhr);
        if (err.status === 401) redirectToSession();
        reject(err);
      } catch {
        reject(new Error(failure().badResponse));
      }
    };
    const form = new FormData();
    form.append('file', file);
    form.append('consent', 'true');
    xhr.send(form);
  });
}

/** One recording; polled while it is `pending`. */
export async function fetchNoteRecording(eventId: string, id: string): Promise<RecordingView> {
  return (await apiRequest<{ source: RecordingView }>(one(eventId, id))).source;
}

/** Every recording of the event, newest first as the server orders them. */
export async function fetchNoteRecordings(eventId: string): Promise<RecordingView[]> {
  return (await apiRequest<{ items: RecordingView[] }>(base(eventId))).items;
}

/** Transcribes the stored file again; answers the recording as `pending`. */
export async function retryNoteRecording(eventId: string, id: string): Promise<RecordingView> {
  const res = await apiRequest<{ source: RecordingView }>(`${one(eventId, id)}/transcribe`, {
    method: 'POST',
  });
  return res.source;
}

/** Deletes one recording permanently (the uploader or a manager of the event). */
export async function deleteNoteRecording(eventId: string, id: string): Promise<void> {
  await apiRequest<void>(one(eventId, id), { method: 'DELETE' });
}
