/**
 * Pure state of the minutes editor on the event detail (H-D3a): what the box holds, which version it
 * started from, and the 409 the server answered. Kept apart from the component so the conflict rules
 * — never throw away what is being typed — are testable without a DOM.
 */
import type { EventNoteStatus } from '@server/pm/enums';
import type { EventDetail } from '~/lib/events-api';
import type { EventNote } from '~/lib/events-notes-api';

/** The newer version a refused save brought back; `latest` null = the document was removed. */
export type NoteConflict = { code: string; message: string | null; latest: EventNote | null };

export type NoteEditorState = {
  /** What the box shows right now. */
  text: string;
  /** `updatedAt` of the version the next save builds on; null while no minutes exist. */
  base: string | null;
  /** The body as last loaded or saved; `text !== saved` means unsaved typing. */
  saved: string;
  status: EventNoteStatus | null;
  conflict: NoteConflict | null;
};

export type NoteEditorAction =
  | { type: 'type'; text: string }
  /** A block from elsewhere (text read from a photo) goes under what is already there, unsaved. */
  | { type: 'append'; text: string }
  | { type: 'saved'; note: EventNote }
  | { type: 'conflict'; conflict: NoteConflict }
  /** The server copy changed (a refetch) while nothing was being typed: follow it. */
  | { type: 'server'; note: EventNote | null }
  /** "Pakai versi terbaru": the box takes the newer text; what was typed is replaced. */
  | { type: 'takeLatest' }
  /** "Pertahankan tulisanku": the typed text stays and the next save builds on the newer version. */
  | { type: 'keepMine' };

export const initialNoteState = (note: EventNote | null): NoteEditorState => ({
  text: note?.body ?? '',
  base: note?.updatedAt ?? null,
  saved: note?.body ?? '',
  status: note?.status ?? null,
  conflict: null,
});

export const isDirty = (s: NoteEditorState): boolean => s.text !== s.saved;

/** `block` under `text`, separated by one empty line; an empty box takes the block alone. */
export const appendBlock = (text: string, block: string): string =>
  text.trim() ? `${text.trimEnd()}\n\n${block}` : block;

/** Moves the editor onto a version from the server; the box text follows. */
const adopt = (s: NoteEditorState, note: EventNote | null): NoteEditorState => ({
  ...initialNoteState(note),
  conflict: null,
  // A removed document leaves an empty box, but nothing that was typed is lost by the call itself.
  text: note ? note.body : s.text,
});

export function noteEditorReducer(s: NoteEditorState, a: NoteEditorAction): NoteEditorState {
  switch (a.type) {
    case 'type':
      return { ...s, text: a.text };
    case 'append':
      return { ...s, text: appendBlock(s.text, a.text) };
    case 'saved':
      return { ...s, base: a.note.updatedAt, saved: a.note.body, status: a.note.status };
    case 'conflict':
      return { ...s, conflict: a.conflict };
    case 'server':
      // Typing in progress or an open conflict wins over a background refetch.
      if (isDirty(s) || s.conflict || (a.note?.updatedAt ?? null) === s.base) return s;
      return adopt(s, a.note);
    case 'takeLatest':
      return s.conflict ? adopt(s, s.conflict.latest) : s;
    case 'keepMine': {
      if (!s.conflict) return s;
      const latest = s.conflict.latest;
      return {
        ...s,
        base: latest?.updatedAt ?? null,
        saved: latest?.body ?? '',
        status: latest?.status ?? null,
        conflict: null,
      };
    }
  }
}

/**
 * Whether the viewer may type: the server's `can.writeNote` (guest, creator, project manager or
 * Admin), the meeting not cancelled (the save would answer EVENT_CANCELED) and the minutes not final.
 */
export function canEditNote(
  event: Pick<EventDetail, 'can' | 'canceledAt'>,
  status: EventNoteStatus | null,
): boolean {
  return event.can.writeNote === true && !event.canceledAt && status !== 'confirmed';
}

/** A final document whose newer version is confirmed cannot take "Pertahankan tulisanku". */
export const conflictIsFinal = (c: NoteConflict): boolean => c.latest?.status === 'confirmed';
