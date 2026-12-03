/**
 * The meeting minutes as one printable document (`/app/events/:id/minutes/print`; owner decision
 * 2 Dec 2026: the browser's "Save as PDF", no PDF on the server, no new dependency).
 *
 * One read with the visibility of the notes page: `getEvent` (a hidden event answers the 404 a
 * missing one gives) and `getOutcomes` (a guest from outside the project gets the created tasks as a
 * count only). Refused with `WRONG_STATE` until the minutes are closed: on a project event by
 * confirming the meeting outcomes, on an event without a project (which has no outcomes) by marking
 * the minutes final. Both end in note status `confirmed`. A personal event prints no outcome
 * sections. Transcripts and photos are appendices the viewer opts into; their text is never logged.
 */
import { and, asc, eq } from 'drizzle-orm';
import type { Principal } from '../access/types';
import { db } from '../db';
import { eventNote, eventNoteSource } from '../db/schema';
import type { TaskStatus } from '../pm/enums';
import type { EventDetail } from './events.dto';
import { loadEventPeople } from './events.participants';
import { getEvent } from './events.query';
import { listPhotos } from './note-sources.service';
import { labelledTranscript } from './note-speakers.format';
import type { OutcomesView } from './outcomes.dto';
import { getOutcomes } from './outcomes.read';

/** A follow-up task as printed: the task's current title and status, the outcome's assignee and due date. */
export type MinutesTask = {
  id: string;
  number: number;
  title: string;
  assignee: string | null;
  dueDate: string | null;
  status: TaskStatus;
};

export type MinutesTranscript = { id: string; createdAt: string; text: string };
export type MinutesPhoto = { id: string; imageUrl: string };

/** Everything the print page shows; appendices are null when they were not asked for. */
export type MinutesView = {
  event: Pick<
    EventDetail,
    'id' | 'title' | 'startsAt' | 'endsAt' | 'locationType' | 'locationText'
  > & {
    project: string | null;
    organiser: string | null;
    attendees: string[];
  };
  body: string;
  /** False on an event without a project: no outcomes exist, so their sections are left out. */
  withOutcomes: boolean;
  decisions: string[];
  information: string[];
  questions: string[];
  tasks: MinutesTask[];
  /** Tasks this viewer may not see by name (a guest from outside the project); 0 otherwise. */
  hiddenTaskCount: number;
  /** Who confirmed (or marked final) the minutes and when (ISO); either may be null on old rows. */
  review: { by: string | null; at: string | null };
  transcripts: MinutesTranscript[] | null;
  photos: MinutesPhoto[] | null;
};

export type MinutesOptions = {
  transcript: boolean;
  photos: boolean;
  /** "Pembicara" in the reader's language, for unnamed speakers. */
  speakerLabel: string;
};

export type GetMinutesResult =
  | { ok: true; view: MinutesView }
  | { ok: false; code: 'NOT_FOUND' }
  /** `needs` names the missing step: confirm the outcomes (project event) or mark the minutes final. */
  | { ok: false; code: 'WRONG_STATE'; needs: MinutesStep };

/** The step that closes the minutes: outcomes on a project event, "Tandai final" without one. */
export type MinutesStep = 'outcomes' | 'final';

type Review = MinutesView['review'];

/**
 * The document without appendices: only confirmed outcomes, tasks only as far as the viewer may
 * see them. An event without a project prints no outcomes at all.
 */
export function toMinutesView(
  event: EventDetail,
  outcomes: OutcomesView,
  review: Review,
): MinutesView {
  const withOutcomes = event.project !== null;
  const kept = withOutcomes ? outcomes.items.filter((i) => i.status === 'confirmed') : [];
  const textsOf = (kind: string) => kept.filter((i) => i.kind === kind).map((i) => i.text);
  const created = new Map(outcomes.createdTasks.map((t) => [t.id, t]));
  const tasks = kept.flatMap((i) => {
    const t = i.kind === 'task' && i.taskId ? created.get(i.taskId) : undefined;
    if (!t) return [];
    const { id, number, title, status } = t;
    return [{ id, number, title, status, assignee: i.assignee?.name ?? null, dueDate: i.dueDate }];
  });
  return {
    event: {
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      locationType: event.locationType,
      locationText: event.locationText,
      project: event.project?.name ?? null,
      organiser: event.creator?.name ?? null,
      attendees: event.participants.map((p) => p.name),
    },
    body: event.note?.body ?? '',
    withOutcomes,
    decisions: textsOf('decision'),
    information: textsOf('info'),
    questions: textsOf('question'),
    tasks,
    hiddenTaskCount:
      withOutcomes && outcomes.createdTasks.length === 0 ? outcomes.createdTaskCount : 0,
    review,
    transcripts: null,
    photos: null,
  };
}

async function loadReview(eventId: string): Promise<Review> {
  const [row] = await db
    .select({ by: eventNote.confirmedBy, at: eventNote.confirmedAt })
    .from(eventNote)
    .where(eq(eventNote.eventId, eventId));
  if (!row) return { by: null, at: null };
  const people = await loadEventPeople([row.by]);
  return {
    by: row.by ? (people.get(row.by)?.name ?? null) : null,
    at: row.at ? row.at.toISOString() : null,
  };
}

/** Finished recordings oldest first, as "Label: text" lines when speakers were separated. */
async function loadTranscripts(eventId: string, label: string): Promise<MinutesTranscript[]> {
  const rows = await db
    .select({
      id: eventNoteSource.id,
      createdAt: eventNoteSource.createdAt,
      transcript: eventNoteSource.transcript,
      speakersStatus: eventNoteSource.speakersStatus,
      utterances: eventNoteSource.utterances,
      names: eventNoteSource.speakerNames,
    })
    .from(eventNoteSource)
    .where(
      and(
        eq(eventNoteSource.eventId, eventId),
        eq(eventNoteSource.kind, 'audio'),
        eq(eventNoteSource.status, 'done'),
      ),
    )
    .orderBy(asc(eventNoteSource.createdAt), asc(eventNoteSource.id));
  return rows.flatMap((r) => {
    const labelled =
      r.speakersStatus === 'done' && r.utterances?.length
        ? labelledTranscript(r.utterances, r.names, label)
        : '';
    const text = labelled || r.transcript?.trim() || '';
    return text ? [{ id: r.id, createdAt: r.createdAt.toISOString(), text }] : [];
  });
}

/**
 * Read photos oldest first: only `done` ones (a pending or failed upload is not part of the
 * minutes), and only while the raw file is stored (a deleted one has no image to print).
 */
async function loadPhotos(p: Principal, eventId: string): Promise<MinutesPhoto[]> {
  const r = await listPhotos(p, eventId);
  if (!r.ok) return [];
  return r.value.items
    .flatMap((s) => (s.status === 'done' && s.imageUrl ? [{ id: s.id, imageUrl: s.imageUrl }] : []))
    .reverse();
}

/**
 * The printable minutes in one call; a hidden event answers 404, minutes that are not closed yet
 * `WRONG_STATE` with the missing step (status `confirmed` is both "outcomes confirmed" and "final").
 */
export async function getMinutes(
  p: Principal,
  eventId: string,
  today: string,
  opts: MinutesOptions,
): Promise<GetMinutesResult> {
  const ev = await getEvent(p, eventId);
  if (!ev.ok) return { ok: false, code: 'NOT_FOUND' };
  const outcomes = await getOutcomes(p, eventId, today);
  if (!outcomes.ok) return { ok: false, code: 'NOT_FOUND' };
  if (outcomes.view.note.status !== 'confirmed') {
    return { ok: false, code: 'WRONG_STATE', needs: ev.event.project ? 'outcomes' : 'final' };
  }
  const [review, transcripts, photos] = await Promise.all([
    loadReview(eventId),
    opts.transcript ? loadTranscripts(eventId, opts.speakerLabel) : null,
    opts.photos ? loadPhotos(p, eventId) : null,
  ]);
  return {
    ok: true,
    view: { ...toMinutesView(ev.event, outcomes.view, review), transcripts, photos },
  };
}
