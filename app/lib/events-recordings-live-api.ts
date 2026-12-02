/**
 * Client of the live recording endpoints (`/api/app/events/:id/note/recordings/.../live*`).
 * TODO(speakers-T2): the types below mirror the plan; switch to the server DTO types once T2 lands.
 */

import { apiRequest, jsonRequest } from './http';
import type { ChunkSender } from './live-recording/upload-queue';

export type LiveSource = { id: string; status: string; origin?: 'live' | 'upload' };
export type LiveStartRequest = { consent: true; mime: string };
export type LiveFinishRequest = {
  pieces: number;
  parts: number;
  durationSeconds: number;
  acceptGaps?: boolean;
};

/** Code of the 409 that finish answers when chunks have not all arrived. */
export const CHUNKS_MISSING_CODE = 'CHUNKS_MISSING';

const base = (eventId: string) => `/api/app/events/${encodeURIComponent(eventId)}/note/recordings`;
const live = (eventId: string, sid: string) => `${base(eventId)}/${encodeURIComponent(sid)}/live`;

/** Opens (or resumes) the live session of this user for the event. */
export async function startLiveRecording(
  eventId: string,
  body: LiveStartRequest,
): Promise<LiveSource> {
  const res = await apiRequest<{ source: LiveSource }>(
    `${base(eventId)}/live`,
    jsonRequest('POST', body),
  );
  return res.source;
}

/** Sends one standalone piece; repeating a seq is answered 200 by the server. */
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
  await apiRequest<unknown>(`${live(eventId, sid)}/pieces/${seq}`, { method: 'PUT', body: form });
}

/** Sends one slice of the continuous recording; the raw bytes are the body. */
export async function uploadLivePart(
  eventId: string,
  sid: string,
  seq: number,
  blob: Blob,
): Promise<void> {
  await apiRequest<void>(`${live(eventId, sid)}/parts/${seq}`, {
    method: 'PUT',
    headers: { 'content-type': blob.type || 'application/octet-stream' },
    body: blob,
  });
}

/** Ends the meeting: the server checks the counts and starts transcription (202) or answers 409. */
export async function finishLiveRecording(
  eventId: string,
  sid: string,
  body: LiveFinishRequest,
): Promise<LiveSource> {
  const res = await apiRequest<{ source: LiveSource }>(
    `${live(eventId, sid)}/finish`,
    jsonRequest('POST', body),
  );
  return res.source;
}

/** True for the 409 that asks the client to resend leftovers. */
export function isChunksMissing(error: unknown): boolean {
  const e = error as { status?: number; code?: string } | null;
  return e?.status === 409 && e.code === CHUNKS_MISSING_CODE;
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
