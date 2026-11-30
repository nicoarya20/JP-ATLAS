/**
 * Pure policy of the meeting outcomes (05-events §2, #6 #8 #18): who may have the minutes sorted
 * into outcomes, and who may confirm them into tasks. Confirming grants nothing beyond normal task
 * creation (user decision): it runs `canCreateTask` last, so a Pemantau, a project in the Trash and
 * a closed project answer exactly as the task form would. Logic only, so the API and the buttons
 * share it.
 */
import { allow, deny } from './decision';
import {
  canViewEvent,
  canWriteNote,
  type EventDecision,
  eventLevel,
  eventOpen,
} from './event.policy';
import { atLeast } from './level';
import { ACCESS_RULES, type AccessRules } from './rules';
import { canCreateTask, type TaskDecision } from './task.policy';
import type { EventSubject, Membership, Principal, ProjectSubject } from './types';

/** An event decision, or the task policy's 404 when the principal cannot see the project at all. */
export type OutcomeDecision = EventDecision | TaskDecision;

/**
 * Whether `p` may confirm the outcomes into tasks: Admin, a manager of the event's project, or the
 * event's creator; the event must be live and not cancelled, linked to a project, and `p` must be
 * allowed to add tasks there. The order decides which message a visible event gives.
 */
export function canConfirmOutcomes(
  p: Principal,
  event: EventSubject,
  project: ProjectSubject | null,
  m: Membership,
  rules: AccessRules = ACCESS_RULES,
): OutcomeDecision {
  const view = canViewEvent(p, event, m, rules);
  if (!view.ok) return view;
  if (project === null) return deny('EVENT_NO_PROJECT');
  // `eventLevel` already ranks Admin above any project role (K6).
  const manages = atLeast(eventLevel(p, event, m, rules), 'manager');
  if (!manages && event.createdBy !== p.id) return deny('NOT_MANAGER');
  const open = eventOpen(event);
  if (!open.ok) return open;
  if (event.canceledAt) return deny('WRONG_STATE');
  return canCreateTask(p, project, m, rules);
}

/**
 * Whether `p` may have the minutes sorted into outcomes: whoever may write the minutes, on an
 * event linked to a project (outcomes exist to become tasks, and a task needs a project).
 *
 * Re-running it replaces the open drafts someone already reviewed (`hasOpenDrafts`: a `draft` or
 * `discarded` outcome without a task), so it then also needs the confirm right: a guest may run
 * the first sort, but not wipe the edits of the person who confirms.
 */
export function canExtractOutcomes(
  p: Principal,
  event: EventSubject,
  project: ProjectSubject | null,
  m: Membership,
  hasOpenDrafts = false,
  rules: AccessRules = ACCESS_RULES,
): OutcomeDecision {
  const write = canWriteNote(p, event, m, rules);
  if (!write.ok) return write;
  if (project === null) return deny('EVENT_NO_PROJECT');
  return hasOpenDrafts ? canConfirmOutcomes(p, event, project, m, rules) : allow();
}
