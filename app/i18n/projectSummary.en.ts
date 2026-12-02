/** English copy for the project Summary additions; mirrors projectSummary.id.ts key for key. */
import type { projectSummaryId } from './projectSummary.id';
import type { Messages } from './types';

export const projectSummaryEn = {
  extendCategory: {
    scope_change: 'Scope change',
    dependency: 'Waiting on others',
    resource: 'Lack of resources',
    other: 'Other',
  },

  extend: {
    open: 'Extend due date',
    title: 'Extend due date',
    current: 'Current due date',
    newDate: 'New due date',
    datePlaceholder: 'Pick or type a date',
    quickLabel: 'Quick add from the current due date',
    quick: { w1: '+1 week', w2: '+2 weeks', m1: '+1 month' },
    category: 'Why is it being extended?',
    categoryPlaceholder: 'Choose a reason',
    reason: 'Explanation',
    reasonHint: 'Keep it short so the team understands. This reason is saved in the history.',
    counter: (used: number, max: number) => `${used} of ${max} characters`,
    submit: 'Extend due date',
    cancel: 'Cancel',
    saved: (date: string) => `Due date extended to ${date}.`,
    failed: 'Could not extend the due date',
    needDate: 'Choose a new due date that is later than the current one.',
    notLater: 'The new due date must be after the current due date.',
    needCategory: 'Choose a reason for the extension first.',
    needReason: 'Write an explanation first so the team understands.',
    tooLong: (max: number) => `The explanation is too long. At most ${max} characters.`,
  },

  badge: {
    label: (n: number) => `Extended ×${n}`,
    title: 'Due date extension history',
    empty: 'No extensions yet.',
    loading: 'Loading history…',
    failed: 'Could not load the history. Try again.',
    retry: 'Try again',
    move: (from: string, to: string) => `${from} → ${to}`,
    by: (name: string | null) => (name ? `by ${name}` : 'by a deleted account'),
    more: (shown: number, total: number) =>
      `Showing ${shown} of ${total} ${total === 1 ? 'extension' : 'extensions'}.`,
  },

  override: {
    menuSet: 'Set condition',
    menuClear: 'Clear condition override',
    title: 'Set project condition',
    intro: 'This condition replaces the automatic one until you remove it.',
    condition: 'Condition',
    reason: 'Reason',
    reasonHint: 'This reason is shown under the project title.',
    expires: 'Applies until (optional)',
    expiresHint: 'Leave empty to keep it until you remove it yourself.',
    datePlaceholder: 'Pick or type a date',
    cancel: 'Cancel',
    submit: 'Apply condition',
    saved: 'Project condition applied.',
    failed: 'Could not apply the condition',
    needCondition: 'Choose the condition to apply.',
    needReason: 'Write a reason first so the team understands.',
    pastEnd: 'The end date cannot be before today.',
    counter: (used: number, max: number) => `${used} of ${max} characters`,
    tooLong: (max: number) => `The reason is too long. At most ${max} characters.`,
    clearTitle: 'Clear the manual condition?',
    clearBody: 'The project condition is calculated automatically from tasks and milestones again.',
    clearConfirm: 'Clear override',
    cleared: 'Manual condition cleared.',
    clearFailed: 'Could not clear the manual condition',
    badge: (by: string | null) =>
      by ? `Condition set manually by ${by}` : 'Condition set manually',
  },

  reasonLine: { why: 'Why' },

  phaseStatus: {
    done: 'Done',
    in_progress: 'Current',
    not_started: 'Upcoming',
  },

  nextPhase: {
    title: 'Next phase & milestone',
    stepperLabel: 'Phase order',
    now: (name: string, percent: number | null) =>
      percent === null ? `Current: ${name}` : `Current: ${name} · ${percent}%`,
    noCurrent: 'No phase is in progress.',
    allDone: 'All phases are done.',
    milestoneLabel: 'Next milestone',
    noMilestone: 'No milestones waiting.',
    seeAll: 'See all phases →',
    empty: 'No phases yet.',
    emptyHint: 'Split the project into phases to make progress easy to see.',
    addPhases: 'Set up phases',
  },

  activity: {
    title: 'Recent activity',
    empty: 'No activity yet.',
    emptyHint: 'Changes to this project will be recorded here.',
    more: 'Load more',
    failed: 'Could not load activity. Try again.',
    retry: 'Try again',
    unknownActor: 'Someone',
  },

  deadlineError: {
    NOT_LATER: 'The new due date must be later than the current due date.',
    NO_DEADLINE: 'This project has no due date yet. Set one under "Edit project" first.',
    PROJECT_CLOSED: 'The due date of a completed or canceled project cannot be extended.',
    NOT_ACTIVE: 'A manual condition can only be set on a running project.',
    REASON_REQUIRED: 'Write the reason so the team understands.',
    notAllowed: 'Only managers of this project can do this.',
  },
} as const satisfies Messages<typeof projectSummaryId>;
