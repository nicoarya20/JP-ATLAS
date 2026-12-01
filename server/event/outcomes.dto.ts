/**
 * Shapes of the meeting outcome routes (05-events #8 #9 #18, screens ⑥ ⑦). Explicit DTOs, not
 * table rows; dates leave the server as ISO strings and `YYYY-MM-DD`. Pure types and constants, so
 * the review screen can import them as is.
 *
 * A person is only ever `{ id, name }` (Q8): no email or phone travels with an outcome.
 */

import type {
  EventNoteStatus,
  EventOutcomeKind,
  EventOutcomeStatus,
  TaskStatus,
} from '../pm/enums';
import type { DenyCode } from '../pm/errors';
import type { PersonRef } from './events.dto';

/** One proposal sorted out of the minutes, as the review screen shows it. */
export type OutcomeView = {
  id: string;
  kind: EventOutcomeKind;
  /** Order in the minutes; the list is already sorted by it. */
  position: number;
  text: string;
  /** The sentence of the minutes the proposal came from, or null. */
  evidenceQuote: string | null;
  /** Null = "Isi dulu": the AI was unsure, or a human cleared it. */
  assignee: PersonRef | null;
  /** The name the AI heard but could not match; a hint for the reviewer only. */
  assigneeHeard: string | null;
  /** `YYYY-MM-DD`, or null = "Isi dulu". */
  dueDate: string | null;
  /** `past` when a still-open draft is due before today (server clock). */
  dueWarning: 'past' | null;
  /** Discarded items stay in the list so the UI can offer "Kembalikan". */
  status: EventOutcomeStatus;
  /** The task a confirmed `task` outcome became; null otherwise (or after that task was purged). */
  taskId: string | null;
  confirmedAt: string | null;
};

/** The minutes' side of the review: its status, its lock version and the outcome revision. */
export type OutcomeNoteView = {
  /** Null while nobody has written any minutes. */
  status: EventNoteStatus | null;
  /** The minutes' optimistic-lock version; send it back as `baseUpdatedAt` when extracting. */
  updatedAt: string | null;
  /** Send it back as `revision` when confirming; any edit or re-extraction bumps it. */
  revision: number;
  /** True when the minutes changed after the outcomes were extracted from them. */
  stale: boolean;
};

/** A task created by confirming the outcomes (screen ⑦: "#nomor + status"). */
export type CreatedTaskRef = { id: string; number: number; title: string; status: TaskStatus };

/** The three outcome actions; the UI hides or greys each button by this. */
export const OUTCOME_ACTIONS = ['extract', 'edit', 'confirm'] as const;
export type OutcomeAction = (typeof OUTCOME_ACTIONS)[number];

/**
 * What the viewer may do: a boolean per action, and for a `false` the deny code that explains it
 * (e.g. `EVENT_NO_PROJECT`, `NOT_MANAGER`, `WRONG_STATE` once confirmed).
 */
export type OutcomeCan = Record<OutcomeAction, boolean> & {
  reasons: Partial<Record<OutcomeAction, DenyCode>>;
};

/** `GET /api/app/events/:id/outcomes`. */
export type OutcomesView = {
  note: OutcomeNoteView;
  items: OutcomeView[];
  /** Empty unless the viewer may see the event's project (a guest from outside it gets `[]`). */
  createdTasks: CreatedTaskRef[];
  /** How many tasks the outcomes became (Trash excluded), shown even when `createdTasks` is hidden. */
  createdTaskCount: number;
  /**
   * Who may be assigned: managers and members of the event's project (at most 200); empty unless
   * `can.edit`, so a guest does not get the project's member list.
   */
  assignees: PersonRef[];
  /** Who the confirm is waiting on ("Menunggu dikonfirmasi oleh …"): the creator by default. */
  waitingFor: PersonRef | null;
  can: OutcomeCan;
};

/** `POST /api/app/events/:id/outcomes/extract` → the new list and the minutes' new state. */
export type ExtractOutcomesResponse = { items: OutcomeView[]; note: OutcomeNoteView };

/** `PATCH /api/app/events/:id/outcomes/:outcomeId` body; a key left out stays as it is. */
export type PatchOutcomeInput = {
  text?: string;
  assigneeId?: string | null;
  dueDate?: string | null;
  kind?: EventOutcomeKind;
  /** `discarded` = Abaikan, `draft` = Kembalikan. Confirming happens only through confirm. */
  status?: 'draft' | 'discarded';
};

/** `PATCH` answer: the item as stored now and the revision a later confirm must send. */
export type PatchOutcomeResponse = { item: OutcomeView; revision: number };

/** `POST /api/app/events/:id/outcomes/confirm` → `replayed` is true for a repeated confirm. */
export type ConfirmOutcomesResponse = {
  createdTasks: CreatedTaskRef[];
  items: OutcomeView[];
  note: OutcomeNoteView;
  replayed: boolean;
};

/** User-facing refusals of the outcome routes, in Indonesian and actionable (R04). */
export const OUTCOME_MESSAGES = {
  confirmed: 'Hasil rapat ini sudah dikonfirmasi, jadi tidak bisa diubah lagi.',
  notWaiting: 'Pilah notulensinya dulu dengan AI, baru hasilnya bisa dikonfirmasi.',
  canceled: 'Acara ini sudah dibatalkan, jadi hasil rapatnya tidak bisa dipilah.',
  emptyText: 'Isi hasil rapat tidak boleh kosong.',
  textTooLong: (max: number) => `Isi hasil rapat maksimal ${max} karakter.`,
  badDate: 'Tenggat bukan tanggal yang sah.',
  badBase: 'Versi notulensi tidak dikenali. Muat versi terbaru, lalu coba lagi.',
  taskRefused: 'Ada hasil rapat yang tidak bisa dijadikan tugas. Periksa lalu coba lagi.',
} as const;
