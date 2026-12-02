/**
 * Client of the live recording and media endpoints (`/api/app/events/:id/note/recordings/...`),
 * items 1–7 of the speaker-separation live contract: start (201 new, 200 resumed), pieces (multipart, 202 new or
 * 200 repeated), parts (raw body, 204), finish (202 or 409 CHUNKS_MISSING with the missing lists),
 * audio (Range-served) and speaker names. Request and response shapes come from
 * server/event/note-live.dto.ts (type-only, no server code in the bundle).
 */

import type {
  LiveChunksMissingError,
  LiveFinishRequest,
  LiveFinishResponse,
  LiveMissing,
  LiveStartRequest,
  LiveStartResponse,
} from '@server/event/note-live.dto';
import type { RecordingSpeakerDetail, RecordingView } from '@server/event/note-recordings.dto';
import { apiRequest, jsonRequest, parseApiError, redirectToSession } from './http';
import type { ChunkSender } from './live-recording/upload-queue';

export type { LiveFinishRequest, LiveStartRequest };
/** Sequence numbers the server has not received, per kind. */
export type MissingChunks = LiveMissing;
export type LiveFinishResult =
  | { ok: true; source: RecordingView }
  | { ok: false; missing: MissingChunks };

/** Code of the 409 that finish answers when chunks have not all arrived. */
export const CHUNKS_MISSING_CODE: LiveChunksMissingError['code'] = 'CHUNKS_MISSING';
const HTTP_OK = 200;
const HTTP_CONFLICT = 409;

const base = (eventId: string) => `/api/app/events/${encodeURIComponent(eventId)}/note/recordings`;
const one = (eventId: string, sid: string) => `${base(eventId)}/${encodeURIComponent(sid)}`;
const live = (eventId: string, sid: string) => `${one(eventId, sid)}/live`;

/** `fetch` that keeps the response (its status and body are part of the answer); non-2xx throws `ApiError`. */
async function send(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, { credentials: 'same-origin', ...init });
  if (res.ok) return res;
  const error = await parseApiError(res.clone());
  if (error.status === 401) redirectToSession();
  if (error.status === HTTP_CONFLICT && error.code === CHUNKS_MISSING_CODE) {
    throw Object.assign(error, { missing: await readMissing(res) });
  }
  throw error;
}

async function readMissing(res: Response): Promise<MissingChunks> {
  const nums = (v: unknown) => (Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : []);
  try {
    const body = (await res.json()) as { missing?: { pieces?: unknown; parts?: unknown } };
    return { pieces: nums(body.missing?.pieces), parts: nums(body.missing?.parts) };
  } catch {
    // A body that is not JSON still means "something is missing"; the client resends all it has.
    return { pieces: [], parts: [] };
  }
}

/** Opens the live session; `resumed` is true when the server handed back an open one (200). */
export async function startLiveRecording(
  eventId: string,
  body: LiveStartRequest,
): Promise<{ source: RecordingView; resumed: boolean }> {
  const res = await send(`${base(eventId)}/live`, jsonRequest('POST', body));
  const { source } = (await res.json()) as LiveStartResponse;
  return { source, resumed: res.status === HTTP_OK };
}

/** Sends one standalone piece; 202 (new) and 200 (already there) both count as stored. */
export async function uploadLivePiece(
  eventId: string,
  sid: string,
  seq: number,
  startMs: number,
  blob: Blob,
): Promise<void> {
  const form = new FormData();
  form.append('file', blob, `piece-${seq}`);
  form.append('startMs', String(Math.round(startMs)));
  await send(`${live(eventId, sid)}/pieces/${seq}`, { method: 'PUT', body: form });
}

/** Sends one slice of the continuous recording; the raw bytes are the body. */
export async function uploadLivePart(
  eventId: string,
  sid: string,
  seq: number,
  blob: Blob,
): Promise<void> {
  await send(`${live(eventId, sid)}/parts/${seq}`, {
    method: 'PUT',
    headers: { 'content-type': blob.type || 'application/octet-stream' },
    body: blob,
  });
}

/** Ends the meeting: 202 starts transcription; 409 CHUNKS_MISSING comes back as `{ ok: false, missing }`. */
export async function finishLiveRecording(
  eventId: string,
  sid: string,
  body: LiveFinishRequest,
): Promise<LiveFinishResult> {
  try {
    const res = await send(`${live(eventId, sid)}/finish`, jsonRequest('POST', body));
    return { ok: true, source: ((await res.json()) as LiveFinishResponse).source };
  } catch (err) {
    if (isChunksMissing(err))
      return { ok: false, missing: (err as { missing: MissingChunks }).missing };
    throw err;
  }
}

/** True for the 409 that asks the client to resend leftovers. */
export function isChunksMissing(error: unknown): boolean {
  const e = error as { status?: number; code?: string } | null;
  return e?.status === HTTP_CONFLICT && e.code === CHUNKS_MISSING_CODE;
}

/** Sender for the upload queue of one live session. */
export function liveChunkSender(eventId: string, sid: string): ChunkSender {
  return async (chunk) => {
    if (chunk.kind === 'piece') {
      await uploadLivePiece(eventId, sid, chunk.seq, chunk.startMs ?? 0, chunk.blob);
    } else {
      await uploadLivePart(eventId, sid, chunk.seq, chunk.blob);
    }
  };
}

/** Where `<audio>` streams the stored recording from (Range requests, same session cookie). */
export const recordingAudioUrl = (eventId: string, sid: string) => `${one(eventId, sid)}/audio`;

/** Who said what in one separated recording (contract item 8); lists never carry the utterances. */
export async function fetchRecordingSpeakers(
  eventId: string,
  sid: string,
): Promise<RecordingSpeakerDetail> {
  const res = await apiRequest<{ speakers: RecordingSpeakerDetail }>(
    `${one(eventId, sid)}/speakers`,
  );
  return res.speakers;
}

/** Saves speaker names keyed by speaker number ("1".."N"); an empty name removes it. */
export async function saveSpeakerNames(
  eventId: string,
  sid: string,
  names: Record<string, string>,
): Promise<RecordingView> {
  const res = await apiRequest<{ source: RecordingView }>(
    `${one(eventId, sid)}/speakers`,
    jsonRequest('PUT', { names }),
  );
  return res.source;
}
