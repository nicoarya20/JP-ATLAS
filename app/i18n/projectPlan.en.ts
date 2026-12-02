/** English copy for the project Phases tab; mirrors projectPlan.id.ts key for key. */
import type { projectPlanId } from './projectPlan.id';
import type { Messages } from './types';

export const projectPlanEn = {
  plan: {
    title: 'Project phases',
    description: 'Split the project into phases in order, then note the key dates in between.',
    loadFailed: 'Could not load the project plan. Reload the page, then try again.',
    phasesTitle: 'Phases',
    phasesLabel: 'Project phase list',
    addPhase: 'Add phase',
    phasesEmptyTitle: 'No phases yet.',
    phasesEmptyBody: 'Add the first phase, for example Planning, Development, Testing.',
    phasesEmptyReader: 'The project managers have not added any phases yet.',
    phaseLimit: (max: number) => `A project can have at most ${max} phases.`,
    noDates: 'No dates set',
    dateRange: (start: string, end: string) => `${start} – ${end}`,
    startsOn: (start: string) => `Starts ${start}`,
    endsOn: (end: string) => `Ends ${end}`,
    moveUp: 'Move up',
    moveDown: 'Move down',
    moveUpOf: (name: string) => `Move phase ${name} up`,
    moveDownOf: (name: string) => `Move phase ${name} down`,
    atTop: 'already at the top',
    atBottom: 'already at the bottom',
    edit: 'Edit',
    editOf: (name: string) => `Edit phase ${name}`,
    remove: 'Delete',
    removeOf: (name: string) => `Delete phase ${name}`,
    position: (n: number, total: number) => `Phase ${n} of ${total}`,
    statusAuto: 'Status follows the tasks',
    statusManual: 'Status set manually',
    statusBackToAuto: 'Back to automatic',
    statusBackToAutoOf: (name: string) => `Set the status of phase ${name} back to automatic`,

    milestonesTitle: 'Milestones',
    milestonesHint: 'Key dates you want to hit, such as a handover or a launch.',
    milestonesLabel: 'Project milestone list',
    addMilestone: 'Add milestone',
    milestonesEmptyTitle: 'No milestones yet.',
    milestonesEmptyBody: 'Add the first key date, such as a handover or a launch.',
    milestonesEmptyReader: 'The project managers have not added any milestones yet.',
    milestoneLimit: (max: number) => `A project can have at most ${max} milestones.`,
    noPhase: 'No phase',
    inPhase: (name: string) => `Phase: ${name}`,
    due: (date: string) => `Date: ${date}`,
    reached: (date: string) => `Reached ${date}`,
    notReached: 'Not reached',
    overdue: 'Past the date',
    markReached: 'Mark as reached',
    markReachedOf: (title: string) => `Mark milestone ${title} as reached`,
    unmarkReached: 'Undo reached',
    unmarkReachedOf: (title: string) => `Undo the reached mark on milestone ${title}`,
    editMilestoneOf: (title: string) => `Edit milestone ${title}`,
    removeMilestoneOf: (title: string) => `Delete milestone ${title}`,
  },

  phaseStatus: {
    not_started: 'Not started',
    in_progress: 'In progress',
    done: 'Done',
  },

  phaseForm: {
    createTitle: 'Add phase',
    editTitle: 'Edit phase',
    name: 'Phase name',
    namePlaceholder: 'For example Planning',
    nameRequired: 'Phase name is required. Enter a name, then save again.',
    nameTooLong: (max: number) =>
      `The name is too long (at most ${max} characters). Shorten it first.`,
    description: 'Notes',
    descriptionTooLong: (max: number) =>
      `The notes are too long (at most ${max} characters). Shorten them first.`,
    startDate: 'Start date',
    endDate: 'End date',
    datePlaceholder: 'Pick a date',
    endBeforeStart: 'The end date cannot be before the start date. Change one of them.',
    status: 'Status',
    statusHint:
      "The status follows this phase's tasks. Choosing another status sets it manually; set it back to automatic from the phase card.",
    createSubmit: 'Save phase',
    editSubmit: 'Save changes',
    cancel: 'Cancel',
  },

  milestoneForm: {
    createTitle: 'Add milestone',
    editTitle: 'Edit milestone',
    titleLabel: 'Milestone title',
    titlePlaceholder: 'For example Handover to the client',
    titleRequired: 'Milestone title is required. Enter a title, then save again.',
    titleTooLong: (max: number) =>
      `The title is too long (at most ${max} characters). Shorten it first.`,
    dueDate: 'Date',
    dueDateRequired: 'Milestone date is required. Pick a date from the calendar.',
    datePlaceholder: 'Pick a date',
    phase: 'Phase (optional)',
    phasePlaceholder: 'No phase',
    createSubmit: 'Save milestone',
    editSubmit: 'Save changes',
    cancel: 'Cancel',
  },

  action: {
    phaseCreated: (name: string) => `Phase "${name}" added.`,
    phaseCreateFailed: 'Could not add the phase',
    phaseUpdated: (name: string) => `Phase "${name}" saved.`,
    phaseUpdateFailed: 'Could not save the phase',
    phaseStatusAuto: (name: string) => `The status of phase "${name}" follows the tasks again.`,
    phaseMoved: (name: string) => `Phase "${name}" moved.`,
    phaseMoveFailed: 'Could not reorder the phases',
    phaseRemoved: (name: string, tasks: number) =>
      tasks > 0
        ? `Phase "${name}" deleted. ${tasks} ${tasks === 1 ? 'task was' : 'tasks were'} unassigned from this phase.`
        : `Phase "${name}" deleted.`,
    phaseRemoveFailed: 'Could not delete the phase',
    milestoneCreated: (title: string) => `Milestone "${title}" added.`,
    milestoneCreateFailed: 'Could not add the milestone',
    milestoneUpdated: (title: string) => `Milestone "${title}" saved.`,
    milestoneUpdateFailed: 'Could not save the milestone',
    milestoneReached: (title: string) => `Milestone "${title}" marked as reached.`,
    milestoneUnreached: (title: string) => `Milestone "${title}" is no longer marked as reached.`,
    milestoneReachFailed: 'Could not change the reached mark',
    milestoneRemoved: (title: string) => `Milestone "${title}" deleted.`,
    milestoneRemoveFailed: 'Could not delete the milestone',
  },

  confirm: {
    removePhaseTitle: (name: string) => `Delete phase "${name}"?`,
    removePhaseBody: (tasks: number) =>
      tasks > 0
        ? `${tasks} ${tasks === 1 ? 'task' : 'tasks'} will be unassigned from this phase; the tasks themselves stay. The phase is deleted permanently and cannot be restored.`
        : 'This phase is deleted permanently and cannot be restored. No tasks are affected.',
    removePhaseLabel: 'Delete phase',
    removeMilestoneTitle: (title: string) => `Delete milestone "${title}"?`,
    removeMilestoneBody: 'This milestone is deleted permanently and cannot be restored.',
    removeMilestoneLabel: 'Delete milestone',
  },

  error: {
    phaseLimit: (max: number) =>
      `A project can have at most ${max} phases. Delete phases you do not use, then try again.`,
    milestoneLimit: (max: number) =>
      `A project can have at most ${max} milestones. Delete milestones you do not use, then try again.`,
    notFound:
      'This phase or milestone was not found. It may have been deleted; reload the page, then try again.',
    notAllowed: 'Only managers of this project can change phases and milestones.',
    inTrash: 'This project is in the Trash. Restore it first.',
    invalid: 'Some fields are not valid. Check the name, dates, and phase, then save again.',
  },
} as const satisfies Messages<typeof projectPlanId>;
