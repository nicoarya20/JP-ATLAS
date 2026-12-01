/**
 * Client of the meeting outcome routes (`/api/app/events/:id/outcomes*`, 05-events #8 #18): read
 * the review screen, let the AI sort the saved minutes, edit one outcome, and confirm them into
 * tasks. A confirm the server refuses with fresh data (409 `OUTCOMES_CHANGED`) or with the outcome
 * whose task was refused (422 + `outcomeId`) comes back as a value so the screen can redraw.
 */
import type {
  ConfirmOutcomesResponse,
  CreatedTaskRef,
  ExtractOutcomesResponse,
  OutcomeNoteView,
  OutcomesView,
  OutcomeView,
  PatchOutcomeInput,
  PatchOutcomeResponse,
} from '@server/event/outcomes.dto';
import { client } from './eden';
import { unwrapEvent } from './events-api';

export type {
  CreatedTaskRef,
  OutcomeNoteView,
  OutcomesView,
  OutcomeView,
  PatchOutcomeInput,
  PatchOutcomeResponse,
};

/** Under `eventKeys.all`, so every event write also refreshes the review screen. */
export const outcomeKeys = {
  detail: (eventId: string) => ['events', 'outcomes', eventId] as const,
};

/** The meeting notes steps page; `langkah` picks the screen (⑤b text, ⑥ tasks). */
export const NOTE_STEPS = ['teks', 'tugas'] as const;
export type NoteStep = (typeof NOTE_STEPS)[number];
export const eventNotesHref = (eventId: string, step: NoteStep = 'teks') =>
  `/app/events/${encodeURIComponent(eventId)}/notes?langkah=${step}`;

/** The step a `?langkah=` value asks for; anything unknown is the first step. */
export const noteStepOf = (value: string | null): NoteStep =>
  value === 'tugas' ? 'tugas' : 'teks';

const pathId = (id: string) => encodeURIComponent(id);

export async function fetchOutcomes(eventId: string): Promise<OutcomesView> {
  return unwrapEvent(
    await client.api.app.events({ id: pathId(eventId) }).outcomes.get(),
  ) as OutcomesView;
}

/** "Lanjut": the AI sorts the minutes saved at `baseUpdatedAt`; AI failures throw `ApiError`. */
export async function extractOutcomes(
  eventId: string,
  baseUpdatedAt: string,
): Promise<ExtractOutcomesResponse> {
  return unwrapEvent(
    await client.api.app.events({ id: pathId(eventId) }).outcomes.extract.post({ baseUpdatedAt }),
  ) as ExtractOutcomesResponse;
}

/** "Ubah" / "Abaikan" / "Kembalikan" on one outcome. */
export async function patchOutcome(
  eventId: string,
  outcomeId: string,
  patch: PatchOutcomeInput,
): Promise<PatchOutcomeResponse> {
  return unwrapEvent(
    await client.api.app
      .events({ id: pathId(eventId) })
      .outcomes({ outcomeId: pathId(outcomeId) })
      .patch(patch),
  ) as PatchOutcomeResponse;
}

/** The fresh review data a 409 carries, with the count the summary shows. */
export type OutcomesFresh = Omit<ConfirmOutcomesResponse, 'replayed'> & {
  createdTaskCount: number;
};

export type ConfirmOutcome =
  | { ok: true; value: ConfirmOutcomesResponse }
  | { ok: false; kind: 'changed'; message: string; fresh: OutcomesFresh }
  | { ok: false; kind: 'refused'; message: string; outcomeId: string; reason: string | null };

const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;

type ConfirmErrorBody = Partial<OutcomesFresh> & {
  error?: unknown;
  code?: unknown;
  outcomeId?: unknown;
  reason?: unknown;
};

/** "Buat N tugas": creates the tasks, all or nothing; other refusals throw `ApiError`. */
export async function confirmOutcomes(eventId: string, revision: number): Promise<ConfirmOutcome> {
  const res = await client.api.app
    .events({ id: pathId(eventId) })
    .outcomes.confirm.post({ revision });
  if (res.error) {
    const v = (res.error.value ?? {}) as ConfirmErrorBody;
    const message = typeof v.error === 'string' ? v.error : '';
    if (res.error.status === HTTP_CONFLICT && v.code === 'OUTCOMES_CHANGED' && v.items && v.note) {
      return {
        ok: false,
        kind: 'changed',
        message,
        fresh: {
          items: v.items,
          note: v.note,
          createdTasks: v.createdTasks ?? [],
          createdTaskCount: v.createdTasks?.length ?? 0,
        },
      };
    }
    if (res.error.status === HTTP_UNPROCESSABLE && typeof v.outcomeId === 'string') {
      return {
        ok: false,
        kind: 'refused',
        message,
        outcomeId: v.outcomeId,
        reason: typeof v.reason === 'string' ? v.reason : null,
      };
    }
  }
  return { ok: true, value: unwrapEvent(res) as ConfirmOutcomesResponse };
}
