/**
 * Live meeting recording ("Rekam rapat"): request and response shapes of
 * `/api/app/events/:id/note/recordings/live*` and its limits. Client-safe: type-only imports and
 * plain constants, so the browser bundle can import this file without server code.
 */
import type { RecordingView } from './note-recordings.dto';

/** The longest live recording (3 h); later pieces and a longer finish are refused. */
export const LIVE_MAX_DURATION_MS = 3 * 60 * 60 * 1000;
/** Slack on `durationSeconds` at finish: the browser's clock runs a little past the last chunk. */
export const LIVE_DURATION_TOLERANCE_SECONDS = 60;
/** One piece (sent to speech-to-text on its own) is at most 5 MB. */
export const LIVE_PIECE_MAX_BYTES = 5 * 1024 * 1024;
/** One part of the continuous recording is at most 2 MB. */
export const LIVE_PART_MAX_BYTES = 2 * 1024 * 1024;
/** Highest chunk number accepted per stream (far above 3 h of any sensible cut or timeslice). */
export const LIVE_MAX_SEQ = 10_000;
/** Media types a live recording may be made in (base type, without `codecs=`). */
export const LIVE_MIME_TYPES = ['audio/webm', 'audio/mp4'] as const;

/** `POST /live`: start, or resume the caller's open session of this event. */
export type LiveStartRequest = { consent: true; mime: string };
/** 201 for a new session, 200 for a resumed one (status `recording`, origin `live`). */
export type LiveStartResponse = { source: RecordingView };

/** `PUT /:sid/live/pieces/:seq` (multipart `file` + `startMs`): 202 new, 200 already stored. */
export type LivePieceResponse = { seq: number };

/** `POST /:sid/live/finish`: how many chunks of each stream the browser made. */
export type LiveFinishRequest = {
  pieces: number;
  parts: number;
  durationSeconds: number;
  /** Finish with what arrived: pieces with gaps, and parts up to the first missing one. */
  acceptGaps?: boolean;
};
/** 202: the row is `pending` while the text and the playable file are assembled. */
export type LiveFinishResponse = { source: RecordingView };

/** Chunk numbers the server has not received. */
export type LiveMissing = { pieces: number[]; parts: number[] };
/** 409 body of a finish while chunks are missing (resend them, or finish with `acceptGaps`). */
export type LiveChunksMissingError = {
  error: string;
  code: 'CHUNKS_MISSING';
  missing: LiveMissing;
};
