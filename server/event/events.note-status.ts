/**
 * Status rules of the minutes once meeting outcomes exist (Putaran 1). A save from the editor
 * may only ask for `draft` or `confirmed`; `waiting_confirm` is set by the server when outcomes
 * were extracted, and plain text edits must not silently drop it back to `draft`. On an event
 * with a project only the outcomes flow ("Hasil rapat") finalizes the minutes, so "Tandai final"
 * is refused there; a personal event keeps it.
 */
import { eq, sql } from 'drizzle-orm';
import { db } from '../db';
import { eventNote } from '../db/schema';
import type { EventNoteStatus, EventNoteWritableStatus } from '../pm/enums';
import type { Executor } from '../pm/tx';

/** Why "Tandai final" is refused on a project event; the user confirms through the outcomes. */
export const CONFIRM_VIA_OUTCOMES = 'Konfirmasi lewat Hasil rapat.';

/** A refusal of the requested status, or the status the save should write. */
export type SaveStatus =
  | { ok: true; status: EventNoteStatus }
  | { ok: false; code: 'WRONG_STATE'; error: string };

/**
 * The status a save writes, given what the writer asked for, what is stored now (undefined for a
 * first save) and whether the event belongs to a project.
 */
export function resolveSaveStatus(
  requested: EventNoteWritableStatus | undefined,
  current: EventNoteStatus | undefined,
  hasProject: boolean,
): SaveStatus {
  if (requested === 'confirmed' && hasProject) {
    return { ok: false, code: 'WRONG_STATE', error: CONFIRM_VIA_OUTCOMES };
  }
  const status = requested ?? 'draft';
  // Editing the text while outcomes await review keeps them awaiting review.
  if (status === 'draft' && current === 'waiting_confirm') return { ok: true, status: current };
  return { ok: true, status };
}

/** Extra columns a server-side status change may write together with the status. */
export type NoteStatusPatch = {
  status: EventNoteStatus;
  confirmedBy?: string | null;
  confirmedAt?: Date | null;
  extractedVersion?: Date | null;
};

/**
 * Changes the minutes' status server-side without bumping `updated_at`, so an editor that is open keeps a valid lock.
 * `updated_at` is the optimistic-lock version; assigning the column to itself stops Drizzle's
 * `$onUpdate` from advancing it. Returns false when the event has no minutes.
 */
export async function setNoteStatusKeepingVersion(
  eventId: string,
  patch: NoteStatusPatch,
  exec: Executor = db,
): Promise<boolean> {
  const rows = await exec
    .update(eventNote)
    .set({ ...patch, updatedAt: sql`${eventNote.updatedAt}` })
    .where(eq(eventNote.eventId, eventId))
    .returning({ id: eventNote.id });
  return rows.length > 0;
}
