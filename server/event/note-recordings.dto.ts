/** Shape of a meeting recording as the API shows it; the storage key and consent details stay on the server. */
import type {
  EventNoteSourceOrigin,
  EventNoteSourceStatus,
  EventNoteSpeakersStatus,
} from '../pm/enums';
import { NOTE_AUDIO_STUCK_MS } from './note-recordings.storage';
import type { NoteSourceRow } from './note-sources.dto';
import { SPEAKER_ERRORS, type SpeakerUtterance, speakersStuckMs } from './note-speakers.format';

/** Speaker separation of a recording (stage 2); null on the view when it was not attempted. */
export type RecordingSpeakers = {
  status: EventNoteSpeakersStatus;
  /** A `pending` separation older than `speakersStuckMs(durationSeconds)`: the job died. */
  stale: boolean;
  /** How many speakers were heard (only when `status` is `done`). */
  count: number | null;
  /** Names given to speakers, keyed by their number; unnamed ones use the default label. */
  names: Record<string, string>;
  /** Why the separation failed (only when `status` is `failed`); the plain text stays usable. */
  errorCode: string | null;
};

/** A live session still receiving audio. */
export type RecordingLive = {
  /** When the last chunk arrived (the session start before the first); see `insertChunk`. */
  lastChunkAt: string;
};

/** `GET /:sid/speakers`: what was said by whom in one separated recording (never in a list). */
export type RecordingSpeakerDetail = {
  /** Speakers are numbered 1, 2, ... in order of first appearance. */
  utterances: SpeakerUtterance[];
  names: Record<string, string>;
  count: number;
};

export type RecordingView = {
  id: string;
  kind: 'audio';
  /** `recording` while a live session still receives audio. */
  status: EventNoteSourceStatus;
  origin: EventNoteSourceOrigin;
  /** A `pending` row older than `NOTE_AUDIO_STUCK_MS`: the work died, the user may retry. */
  stale: boolean;
  mime: string;
  byteSize: number;
  durationSeconds: number | null;
  /** Only when `status` is `done`. */
  transcript: string | null;
  /** Why the last attempt failed (only when `status` is `failed`). */
  errorCode: string | null;
  /** True while the raw file is still stored, i.e. a retry is possible. */
  rawAvailable: boolean;
  /** The stored file can be played (it exists and is no longer being recorded). */
  playable: boolean;
  speakers: RecordingSpeakers | null;
  /** Only while `status` is `recording`. */
  live: RecordingLive | null;
  createdAt: string;
  deleteRawAfter: string;
  uploadedBy: { id: string; name: string } | null;
};

/** Generic reason for a failed row stored before the reason was kept. */
export const FALLBACK_ERROR_CODE = 'TRANSCRIBE_FAILED';

function speakersOf(row: NoteSourceRow, now: number): RecordingSpeakers | null {
  const status = row.speakersStatus;
  if (!status) return null;
  const started = row.speakersStartedAt?.getTime();
  return {
    status,
    stale:
      status === 'pending' &&
      started !== undefined &&
      now - started >= speakersStuckMs(row.durationSeconds),
    count: status === 'done' ? row.speakerCount : null,
    names: row.speakerNames,
    errorCode: status === 'failed' ? (row.speakersErrorCode ?? SPEAKER_ERRORS.failed) : null,
  };
}

export function toRecordingView(row: NoteSourceRow, now = Date.now()): RecordingView {
  return {
    id: row.id,
    kind: 'audio',
    status: row.status,
    origin: row.origin,
    stale: row.status === 'pending' && now - row.updatedAt.getTime() >= NOTE_AUDIO_STUCK_MS,
    mime: row.mime,
    byteSize: row.byteSize,
    durationSeconds: row.durationSeconds,
    transcript: row.status === 'done' ? row.transcript : null,
    errorCode: row.status === 'failed' ? (row.errorCode ?? FALLBACK_ERROR_CODE) : null,
    rawAvailable: row.storageKey !== null,
    playable: row.storageKey !== null && row.status !== 'recording',
    speakers: row.status === 'done' ? speakersOf(row, now) : null,
    live: row.status === 'recording' ? { lastChunkAt: row.updatedAt.toISOString() } : null,
    createdAt: row.createdAt.toISOString(),
    deleteRawAfter: row.deleteRawAfter.toISOString(),
    uploadedBy: row.uploadedBy ? { id: row.uploadedBy, name: row.uploaderName ?? '' } : null,
  };
}
