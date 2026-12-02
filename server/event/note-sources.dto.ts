/** Shape of a meeting photo as the API shows it; the storage key never leaves the server. */
import type { SpeakerUtterance } from '../ai/adapters/assemblyai.adapter';
import type {
  EventNoteSourceKind,
  EventNoteSourceOrigin,
  EventNoteSourceStatus,
  EventNoteSpeakersStatus,
} from '../pm/enums';

/** A photo is never `recording` (that state belongs to a live recording). */
export type PhotoStatus = Exclude<EventNoteSourceStatus, 'recording'>;

export type NoteSourceView = {
  id: string;
  status: PhotoStatus;
  transcript: string | null;
  /** Proxy path of the raw photo, or null once the raw photo was deleted. */
  imageUrl: string | null;
  createdAt: string;
  deleteRawAfter: string;
  uploadedBy: { id: string; name: string } | null;
};

export type NoteSourceRow = {
  id: string;
  eventId: string | null;
  kind: EventNoteSourceKind;
  status: EventNoteSourceStatus;
  storageKey: string | null;
  mime: string;
  byteSize: number;
  /** Audio only: length and spoken language of the recording. */
  durationSeconds: number | null;
  language: string | null;
  /** Audio only: reason of the last failed attempt. */
  errorCode: string | null;
  /** Audio only (migration 0043): upload or live, and the speaker separation result. */
  origin: EventNoteSourceOrigin;
  speakersStatus: EventNoteSpeakersStatus | null;
  speakersErrorCode: string | null;
  speakersStartedAt: Date | null;
  utterances: SpeakerUtterance[] | null;
  speakerCount: number | null;
  speakerNames: Record<string, string>;
  transcript: string | null;
  uploadedBy: string | null;
  uploaderName: string | null;
  createdAt: Date;
  /** Last state change; tells a running read from a stuck `pending` one. */
  updatedAt: Date;
  deleteRawAfter: Date;
};

export const imageUrlOf = (eventId: string, sourceId: string) =>
  `/api/app/events/${eventId}/note/photos/${sourceId}/image`;

export function toView(row: NoteSourceRow, eventId: string): NoteSourceView {
  return {
    id: row.id,
    status: row.status === 'recording' ? 'pending' : row.status,
    transcript: row.transcript,
    imageUrl: row.storageKey ? imageUrlOf(eventId, row.id) : null,
    createdAt: row.createdAt.toISOString(),
    deleteRawAfter: row.deleteRawAfter.toISOString(),
    uploadedBy: row.uploadedBy ? { id: row.uploadedBy, name: row.uploaderName ?? '' } : null,
  };
}
