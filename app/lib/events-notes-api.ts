/**
 * Client of `PUT /api/app/events/:id/note` (S7 E-05, H-D3a): saves the typed minutes under the
 * optimistic lock. A save that lost the lock — or reached a document someone already marked final —
 * answers 409 with the newer minutes in `note`; that comes back as a value, not a throw, so the page
 * can show the newer text beside what is still being typed instead of losing it (P6 §4).
 */
import type { EventNoteWritableStatus } from '@server/pm/enums';
import { client } from './eden';
import type { EventDetail } from './events-api';
import { unwrapEvent } from './events-api';

/** The minutes as the detail read and every save return them. */
export type EventNote = NonNullable<EventDetail['note']>;

export type SaveNoteBody = {
  body: string;
  /** `waiting_confirm` is set by the server only, so a save asks for one of these two. */
  status: EventNoteWritableStatus;
  /** `updatedAt` of the version the writer loaded; null when there were no minutes yet. */
  baseUpdatedAt: string | null;
};

/**
 * A landed save, or the 409 that carries the version that won: `NOTE_CONFLICT` (someone saved
 * first; `latest` is null when the document is gone) or `WRONG_STATE` (it is final now).
 */
export type SaveNoteOutcome =
  | { ok: true; note: EventNote }
  | { ok: false; code: string; message: string | null; latest: EventNote | null };

const HTTP_CONFLICT = 409;

type ConflictValue = { error?: unknown; code?: unknown; note?: unknown };

/** Saves the minutes; a 409 with the newer text is an outcome, every other refusal throws `ApiError`. */
export async function saveEventNote(id: string, body: SaveNoteBody): Promise<SaveNoteOutcome> {
  const res = await client.api.app.events({ id: encodeURIComponent(id) }).note.put(body);
  if (res.error && res.error.status === HTTP_CONFLICT) {
    const v = (res.error.value ?? {}) as ConflictValue;
    // EVENT_CANCELED is a 409 too, but carries no `note`: it stays an error for the toast.
    if ('note' in v) {
      return {
        ok: false,
        code: typeof v.code === 'string' ? v.code : 'NOTE_CONFLICT',
        message: typeof v.error === 'string' ? v.error : null,
        latest: (v.note as EventNote | null) ?? null,
      };
    }
  }
  const saved = unwrapEvent(res) as { note: EventNote };
  return { ok: true, note: saved.note };
}
