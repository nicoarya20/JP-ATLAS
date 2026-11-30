/**
 * The review screen of the meeting outcomes in one read (`GET /api/app/events/:id/outcomes`,
 * screens ⑥ ⑦): the outcomes, the minutes' lock state, the tasks already created, the assignee
 * list, who the confirm waits on, and `can` from the same policies the write routes run.
 *
 * Names stay inside the project: the assignee list goes only to whoever may edit (`can.edit`),
 * and the created tasks' numbers and titles only to whoever may see the project; others get `[]`
 * and the count (`createdTaskCount`).
 */
import { canViewEvent } from '../access/event.policy';
import { canConfirmOutcomes, canExtractOutcomes } from '../access/event-outcome.policy';
import { canViewProject } from '../access/project.policy';
import type { Principal } from '../access/types';
import type { DenyCode, PmCode } from '../pm/errors';
import {
  OUTCOME_ACTIONS,
  type OutcomeCan,
  type OutcomeNoteView,
  type OutcomesView,
} from './outcomes.dto';
import {
  apiCodeOf,
  hasOpenDrafts,
  loadCreatedTasks,
  loadNoteState,
  loadOutcomeContext,
  loadOutcomeRows,
  loadProjectPeople,
  loadWaitingFor,
  type OutcomeContext,
  toOutcomeViews,
} from './outcomes.query';

/** A refused decision as the deny code the UI explains; a hidden subject reads as "not a member". */
const reasonOf = (code: string): DenyCode =>
  code === 'NOT_VISIBLE' || code === 'NOT_FOUND' ? 'NOT_MEMBER' : (code as DenyCode);

/** One action's verdict: the policy first, then the state of the minutes (`WRONG_STATE`). */
function verdict(d: { ok: true } | { ok: false; code: string }, stateOk: boolean) {
  if (!d.ok) return { ok: false, reason: reasonOf(d.code) } as const;
  return stateOk ? ({ ok: true } as const) : ({ ok: false, reason: 'WRONG_STATE' } as const);
}

/** The `can` of the review screen, from the same policies the write routes run. */
export function outcomeCan(
  p: Principal,
  c: OutcomeContext,
  note: OutcomeNoteView,
  drafts: boolean,
): OutcomeCan {
  const open = note.status !== 'confirmed';
  const confirm = canConfirmOutcomes(p, c.subject, c.project, c.m);
  const extract = canExtractOutcomes(p, c.subject, c.project, c.m, drafts);
  const all = {
    extract: verdict(extract, open && !c.row.canceledAt),
    edit: verdict(confirm, open),
    confirm: verdict(confirm, note.status === 'waiting_confirm'),
  };
  const can: OutcomeCan = { extract: false, edit: false, confirm: false, reasons: {} };
  for (const action of OUTCOME_ACTIONS) {
    const v = all[action];
    can[action] = v.ok;
    if (!v.ok) can.reasons[action] = v.reason;
  }
  return can;
}

export type GetOutcomesResult = { ok: true; view: OutcomesView } | { ok: false; code: PmCode };

/** The review screen in one call; a hidden event and a missing one answer the same 404. */
export async function getOutcomes(
  p: Principal,
  eventId: string,
  today: string,
): Promise<GetOutcomesResult> {
  const c = await loadOutcomeContext(p, eventId);
  if (!c) return { ok: false, code: 'NOT_FOUND' };
  const view = canViewEvent(p, c.subject, c.m);
  if (!view.ok) return { ok: false, code: apiCodeOf(view.code) };
  const [rows, note, people, waitingFor] = await Promise.all([
    loadOutcomeRows(eventId),
    loadNoteState(eventId),
    c.row.projectId ? loadProjectPeople(c.row.projectId, eventId) : Promise.resolve([]),
    loadWaitingFor(c.row),
  ]);
  const [items, createdTasks] = await Promise.all([
    toOutcomeViews(rows, today),
    loadCreatedTasks(rows),
  ]);
  const can = outcomeCan(p, c, note, hasOpenDrafts(rows));
  // A guest from outside the project sees the meeting, not the project's people or tasks.
  const seesProject = c.project !== null && canViewProject(p, c.project, c.m).ok;
  return {
    ok: true,
    view: {
      note,
      items,
      createdTasks: seesProject ? createdTasks : [],
      createdTaskCount: createdTasks.length,
      assignees: can.edit ? people.map(({ id, name }) => ({ id, name })) : [],
      waitingFor,
      can,
    },
  };
}
