/** Shape of a meeting photo as the API shows it; the storage key never leaves the server. */
import type { EventNoteSourceKind, EventNoteSourceStatus } from '../pm/enums';

export type NoteSourceView = {
  id: string;
  status: EventNoteSourceStatus;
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
    status: row.status,
    transcript: row.transcript,
    imageUrl: row.storageKey ? imageUrlOf(eventId, row.id) : null,
    createdAt: row.createdAt.toISOString(),
    deleteRawAfter: row.deleteRawAfter.toISOString(),
    uploadedBy: row.uploadedBy ? { id: row.uploadedBy, name: row.uploaderName ?? '' } : null,
  };
}
