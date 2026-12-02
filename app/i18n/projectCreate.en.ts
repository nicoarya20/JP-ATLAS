/** English copy for creating a project from a story or a template; mirrors projectCreate.id.ts key for key. */
import { PROJECT_DRAFT_TEXT_MAX } from '@server/ai/project-draft.limits';
import type { projectCreateId } from './projectCreate.id';
import type { Messages } from './types';

export const projectCreateEn = {
  story: {
    textLabel: 'Describe your project',
    textPlaceholder:
      'Example: I want to renovate the kitchen. Week one: buy materials. Week two: tear out and install. Deadline one month from now, high priority.',
    textHint: (len: number) => `${len}/${PROJECT_DRAFT_TEXT_MAX} characters`,
    submit: 'Draft the project',
    composing: 'Drafting…',
    back: 'Back to the options',
    editStory: 'Edit description',
    fallbackNotice:
      'Describe your project is not available right now. Your text has been moved to the description field — continue in the form.',
    rateLimited: (seconds: number) =>
      `You are using this too often. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`,
    genericError: 'Could not draft the project. Try again.',
    reviewTitle: 'Review the project draft',
    reviewDescription:
      'AI drafted the phases and tasks you mentioned, without adding tasks of its own. Edit, complete, or delete them before saving.',
    questionTitle: 'The description is not clear yet',
    questionHint: 'Add more detail to your description, then draft again.',
    questionFallback: 'Just use the form',
    phasesTitle: 'Phases',
    looseTasksTitle: 'Tasks without a phase',
    noPhases: 'No phases were suggested.',
    noLooseTasks: 'No loose tasks were suggested.',
    removePhase: 'Delete this phase',
    removeTask: 'Delete this task',
    phaseStart: 'Start',
    phaseEnd: 'End',
    phaseDatePlaceholder: 'Pick a date',
    phaseDescription: 'Phase description',
    phaseDescriptionPlaceholder: 'No description yet',
    phaseEndBeforeStart: 'The end date cannot be before the start date.',
    phaseOutOfOrder: 'Starts before the phase above it. Put the dates in order.',
    phaseBeforeProject: (date: string) => `Cannot be before the project starts (${date}).`,
    phaseAfterDue: (date: string) => `Cannot be after the project due date (${date}).`,
    phaseDatesInvalid: 'Check the phase dates marked in red, then create the project again.',
    membersTitle: 'Suggested members',
    membersHint:
      'People mentioned in your description. Tick the ones you want to add; unticked people are not added.',
    noSuggestions: 'No one in your description matches an account.',
    mentionedAs: (name: string) => `Mentioned as "${name}"`,
    addSuggestion: (name: string) => `Add ${name} as a member`,
    roleOf: (name: string) => `${name}'s role`,
    unmatched: (name: string) =>
      `"${name}" was not found. Add them in the Members field if needed.`,
    submitCreate: 'Create project',
    submitFailed: 'Could not create the project',
    templateSaved: (name: string) => `Template "${name}" saved.`,
    templateSaveFailed: 'Could not save the template',
  },

  template: {
    pickerTitle: 'Choose a template',
    pickerEmpty: 'No templates yet.',
    pickerEmptyHint:
      'Templates are made from existing projects. Open a project, then choose "Save as template".',
    openProjects: 'View projects',
    useButton: 'Use template',
    deleteButton: 'Delete template',
    sourceProject: 'From a project',
    sourceStory: 'From an AI description',
    sourceManual: 'Manual',
    phaseCount: (n: number) => `${n} ${n === 1 ? 'phase' : 'phases'}`,
    taskCount: (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`,
    createdAt: (date: string) => `Created ${date}`,
    deleteConfirmTitle: (name: string) => `Delete template "${name}"?`,
    deleteConfirmBody: 'This template will be deleted permanently.',
    deleteConfirmLabel: 'Delete template',
    deleted: (name: string) => `Template "${name}" deleted.`,
    deleteFailed: 'Could not delete the template',
    loadFailed: 'Could not load the template list',

    saveFromProject: 'Save as template',
    saveDialogTitle: 'Save as template',
    saveDialogHint:
      'Only the skeleton is saved: phases, tasks, and the day offsets. People, statuses, and progress are not included.',
    saveDialogSubmit: 'Save template',
    cancel: 'Cancel',
    saved: (name: string) => `Template "${name}" saved.`,
    savedOmitted: (name: string, phases: number, tasks: number) =>
      `Template "${name}" saved, but ${[
        phases > 0 ? `${phases} ${phases === 1 ? 'phase' : 'phases'}` : '',
        tasks > 0 ? `${tasks} ${tasks === 1 ? 'task' : 'tasks'}` : '',
      ]
        .filter(Boolean)
        .join(' and ')} could not be included because of the template size limit.`,
    saveFailed: 'Could not save the template. Try again.',
    nameLabel: 'Template name',
    descriptionLabel: 'Description',

    useFormTitle: (name: string) => `Use template "${name}"`,
    startDateLabel: 'Start date',
    startDateHint: 'Every "day N" in the template is counted from this date.',
    priorityLabel: 'Priority',
    dueDateLabel: 'Due date',
    dueDateHint: 'Optional. Leave empty if the project has no due date yet.',
    dueDateSuggested: (days: number) =>
      `Filled in from the template phases (day ${days}). Change or clear it if needed.`,
    dueBeforeStart: 'The due date cannot be before the start date.',
    nameOverrideLabel: 'Project name (optional, fill in to replace)',
    useSubmit: 'Use template',
    useFailed: 'Could not create the project from the template',
    applySucceeded: (name: string) => `Project "${name}" created from the template.`,
  },
} as const satisfies Messages<typeof projectCreateId>;
