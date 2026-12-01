/** Shape of a meeting recording as the API shows it; the storage key and consent details stay on the server. */
import type { EventNoteSourceStatus } from '../pm/enums';
import { NOTE_AUDIO_STUCK_MS } from './note-recordings.storage';
import type { NoteSourceRow } from './note-sources.dto';

export type RecordingView = {
  id: string;
  kind: 'audio';
  status: EventNoteSourceStatus;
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
  createdAt: string;
  deleteRawAfter: string;
  uploadedBy: { id: string; name: string } | null;
};

/** Generic reason when the real one is unknown (a restart forgot it). */
export const FALLBACK_ERROR_CODE = 'TRANSCRIBE_FAILED';

const g = globalThis as typeof globalThis & { __simplePmRecordingErrors?: Map<string, string> };
// The reason of a failure is kept in memory only (no column for it); the SSR bundle is a second copy of this module.
g.__simplePmRecordingErrors ??= new Map();
const reasons = g.__simplePmRecordingErrors;
const REASONS_MAX = 500;

export function rememberError(id: string, code: string): void {
  if (reasons.size >= REASONS_MAX) reasons.delete(reasons.keys().next().value as string);
  reasons.set(id, code);
}
export const forgetError = (id: string) => reasons.delete(id);

export function toRecordingView(row: NoteSourceRow, now = Date.now()): RecordingView {
  return {
    id: row.id,
    kind: 'audio',
    status: row.status,
    stale: row.status === 'pending' && now - row.updatedAt.getTime() >= NOTE_AUDIO_STUCK_MS,
    mime: row.mime,
    byteSize: row.byteSize,
    durationSeconds: row.durationSeconds,
    transcript: row.status === 'done' ? row.transcript : null,
    errorCode: row.status === 'failed' ? (reasons.get(row.id) ?? FALLBACK_ERROR_CODE) : null,
    rawAvailable: row.storageKey !== null,
    createdAt: row.createdAt.toISOString(),
    deleteRawAfter: row.deleteRawAfter.toISOString(),
    uploadedBy: row.uploadedBy ? { id: row.uploadedBy, name: row.uploaderName ?? '' } : null,
  };
}
