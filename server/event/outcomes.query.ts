/**
 * Reads of the meeting outcomes (05-events #8 #18, screens ⑥ ⑦): the event context every outcome
 * route starts from, the outcome rows as `OutcomeView`, the minutes' lock state, the tasks already
 * created, and the people who may be assigned. Writes live in the `outcomes.*.service.ts` files.
 *
 * Never reads or returns the minutes' body: only the extract service needs it, and it loads it
 * itself. No `new Date()`: "today" arrives from the caller's clock.
 */
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { EventSubject, Membership, Principal, ProjectSubject } from '../access/types';
import { db } from '../db';
import {
  eventNote,
  eventOutcome,
  eventParticipant,
  profile,
  projectMember,
  task,
  user,
} from '../db/schema';
import type { PmCode } from '../pm/errors';
import type { Executor } from '../pm/tx';
import { displayNameSql } from '../profile/profile.name';
import { TASK_WORKER_ROLES } from '../task/task.limits';
import type { EventRow, PersonRef } from './events.dto';
import { loadEventPeople, loadParticipantSummaries } from './events.participants';
import { loadEventRow, membershipFor, projectSubjectOf, subjectOf } from './events.sql';
import type { CreatedTaskRef, OutcomeNoteView, OutcomeView } from './outcomes.dto';

/** Most people the assignee picker (and the AI's people list) offers. */
export const OUTCOME_PEOPLE_MAX = 200;

/** Everything a policy check of one event needs, read once per request. */
export type OutcomeContext = {
  row: EventRow;
  subject: EventSubject;
  project: ProjectSubject | null;
  m: Membership;
};

/** The event, its project and the viewer's membership and guest flag; undefined when it does not exist. */
export async function loadOutcomeContext(
  p: Principal,
  eventId: string,
  exec: Executor = db,
): Promise<OutcomeContext | undefined> {
  const row = await loadEventRow(eventId, exec);
  if (!row) return undefined;
  const [guests, m] = await Promise.all([
    loadParticipantSummaries(p.id, [eventId], exec),
    membershipFor(p, row.projectId, exec),
  ]);
  const isGuest = guests.get(eventId)?.isParticipant ?? false;
  return { row, subject: subjectOf(row, isGuest), project: projectSubjectOf(row), m };
}

/** A policy code as an API code: a hidden event or project answers the 404 a missing one gives (D8). */
export const apiCodeOf = (code: string): PmCode =>
  (code === 'NOT_VISIBLE' ? 'NOT_FOUND' : code) as PmCode;

export type OutcomeRow = typeof eventOutcome.$inferSelect;

/** The event's outcomes in position order; `lock` takes row locks for a write in the same tx. */
export async function loadOutcomeRows(
  eventId: string,
  exec: Executor = db,
  lock = false,
): Promise<OutcomeRow[]> {
  const q = exec
    .select()
    .from(eventOutcome)
    .where(eq(eventOutcome.eventId, eventId))
    .orderBy(asc(eventOutcome.position), asc(eventOutcome.id));
  return lock ? q.for('update') : q;
}

/** Whether a re-extraction would replace drafts someone may have reviewed (no task yet, not confirmed). */
export const hasOpenDrafts = (rows: readonly OutcomeRow[]): boolean =>
  rows.some((r) => r.taskId === null && (r.status === 'draft' || r.status === 'discarded'));

/** Rows as the screen shows them; `today` (`YYYY-MM-DD`) marks open drafts already overdue. */
export async function toOutcomeViews(
  rows: readonly OutcomeRow[],
  today: string,
  exec: Executor = db,
): Promise<OutcomeView[]> {
  const people = await loadEventPeople(
    rows.map((r) => r.assigneeId),
    exec,
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    position: r.position,
    text: r.text,
    evidenceQuote: r.evidenceQuote,
    assignee: r.assigneeId ? (people.get(r.assigneeId) ?? null) : null,
    assigneeHeard: r.assigneeHeard,
    dueDate: r.dueDate,
    dueWarning: r.status === 'draft' && r.dueDate !== null && r.dueDate < today ? 'past' : null,
    status: r.status,
    taskId: r.taskId,
    confirmedAt: r.confirmedAt ? r.confirmedAt.toISOString() : null,
  }));
}

/** The minutes' lock state; every field empty while nobody has written any minutes. */
export async function loadNoteState(
  eventId: string,
  exec: Executor = db,
  lock = false,
): Promise<OutcomeNoteView> {
  const q = exec
    .select({
      status: eventNote.status,
      updatedAt: eventNote.updatedAt,
      revision: eventNote.outcomesRevision,
      // Compared in SQL: the copy keeps the column's microseconds, a JS Date would drop them.
      stale: sql<boolean>`coalesce(${eventNote.updatedAt} > ${eventNote.extractedVersion}, false)`,
    })
    .from(eventNote)
    .where(eq(eventNote.eventId, eventId));
  const [row] = await (lock ? q.for('update') : q);
  if (!row) return { status: null, updatedAt: null, revision: 0, stale: false };
  return { ...row, updatedAt: row.updatedAt.toISOString() };
}

/** Tasks the confirmed outcomes became, in outcome order; tasks in the Trash are left out. */
export async function loadCreatedTasks(
  rows: readonly OutcomeRow[],
  exec: Executor = db,
): Promise<CreatedTaskRef[]> {
  const ids = rows.map((r) => r.taskId).filter((id): id is string => id !== null);
  if (ids.length === 0) return [];
  const found = await exec
    .select({ id: task.id, number: task.number, title: task.title, status: task.status })
    .from(task)
    .where(and(inArray(task.id, ids), isNull(task.deletedAt)));
  const byId = new Map(found.map((t) => [t.id, t]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export type OutcomePerson = PersonRef & { present: boolean };

/**
 * Managers and members of the project (those who may do a task), by name, at most
 * `OUTCOME_PEOPLE_MAX`; `present` marks the ones on the event's guest list.
 */
export async function loadProjectPeople(
  projectId: string,
  eventId: string,
  exec: Executor = db,
): Promise<OutcomePerson[]> {
  return exec
    .select({
      id: user.id,
      name: displayNameSql,
      present: sql<boolean>`(${eventParticipant.userId} IS NOT NULL)`,
    })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .leftJoin(profile, eq(profile.userId, user.id))
    .leftJoin(
      eventParticipant,
      and(eq(eventParticipant.eventId, eventId), eq(eventParticipant.userId, user.id)),
    )
    .where(
      and(
        eq(projectMember.projectId, projectId),
        inArray(projectMember.role, [...TASK_WORKER_ROLES]),
      ),
    )
    .orderBy(asc(displayNameSql), asc(user.id))
    .limit(OUTCOME_PEOPLE_MAX);
}

const ADMIN_ROLES = ['admin', 'super-admin'];

/**
 * Who the confirm is waiting on: the event's creator while they can still add tasks to the project
 * (a manager or member there, or an Admin), else the project's lead; null when neither exists.
 */
export async function loadWaitingFor(
  row: EventRow,
  exec: Executor = db,
): Promise<PersonRef | null> {
  let pick = row.projectLeadId;
  if (row.createdBy && row.projectId) {
    const [creator] = await exec
      .select({ appRole: user.role, projectRole: projectMember.role })
      .from(user)
      .leftJoin(
        projectMember,
        and(eq(projectMember.userId, user.id), eq(projectMember.projectId, row.projectId)),
      )
      .where(eq(user.id, row.createdBy));
    const works = TASK_WORKER_ROLES.some((r) => r === creator?.projectRole);
    if (creator && (works || ADMIN_ROLES.includes(creator.appRole ?? ''))) pick = row.createdBy;
  }
  if (!pick) return null;
  return (await loadEventPeople([pick], exec)).get(pick) ?? null;
}
