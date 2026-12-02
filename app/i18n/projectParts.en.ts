/** English copy for smaller project parts; mirrors projectParts.id.ts key for key. */
import type { projectPartsId } from './projectParts.id';
import type { Messages } from './types';

export const projectPartsEn = {
  attention: {
    chip: 'Needs attention',
    hint: 'Only running projects that are at risk or off track',
    emptyTitle: 'No projects need attention.',
    emptyBody: 'Everything is on track.',
  },

  ganttPlan: {
    status: {
      not_started: 'not started',
      in_progress: 'in progress',
      done: 'done',
    },
    stage: (name: string, from: string, to: string, status: string) =>
      `Phase ${name}: ${from} to ${to} (${status})`,
    milestoneReached: (title: string, date: string) => `Milestone ${title}: ${date} (reached)`,
    milestoneOpen: (title: string, date: string) => `Milestone ${title}: ${date} (not reached)`,
    legendTitle: 'What phases and milestones mean',
    legendWhere: 'Phases sit inside the project bar, milestones above it.',
    legendStage: {
      done: 'Phase done',
      in_progress: 'Phase in progress',
      not_started: 'Phase not started',
    },
    legendMilestoneReached: 'Milestone reached',
    legendMilestoneOpen: 'Milestone not reached',
  },

  chooser: {
    title: 'Create a new project',
    description: 'Choose how to start. You can change everything later.',
    back: 'Back to projects',
    backToChooser: 'Back to the options',
    recommended: 'Recommended',
    choose: 'Choose',
    storyDisabled: 'Describe your project has not been enabled by the app administrator.',
    storyDisabledHint: 'Create the project with the form or from a template.',
    unavailable: 'Not available',
    toForm: 'Fill in the form myself',
    form: {
      title: 'Fill in the form myself',
      body: 'Enter the project details directly in a form. Only the name is required.',
      note: 'Best when you already know what you need.',
    },
    story: {
      title: 'Describe your project',
      body: 'Describe the project as you would to a friend. AI drafts the phases and tasks you mention, and suggests the people you mention as members.',
      note: 'AI does not add tasks you did not mention. You review the draft before the project is created.',
    },
    template: {
      title: 'Use a template',
      body: 'Start from the structure of a project you made before.',
      note: 'Best for projects similar to an earlier one.',
    },
  },

  history: {
    title: 'Activity history',
    description: 'All changes to this project and its tasks, newest first.',
    filterLabel: 'Filter activity',
    kinds: { semua: 'All', proyek: 'Project & phases', tugas: 'Tasks', anggota: 'Members' },
    colWhat: 'Activity',
    colWho: 'By',
    colWhen: 'When',
    empty: 'No activity yet.',
    emptyHint: 'Changes to this project will be recorded here.',
    emptyFiltered: 'No activity of this kind yet.',
    emptyFilteredHint: 'Choose "All" to see other activity in this project.',
    showAll: 'Show all',
    more: 'Load more',
    failed: 'Could not load older activity. Try again.',
    retry: 'Try again',
    unknownActor: 'Someone',
    openTask: (n: number) => `Open task #${n}`,
    seeAll: 'See all activity',
  },

  edit: {
    title: 'Edit project',
    description: "Change this project's name, description, priority, dates, status, or lead.",
    forbidden: 'Only managers of this project and Admins can edit it.',
    status: 'Status',
    statusHint: 'The status can move anywhere, including from Completed back to Active.',
    leadHint:
      'Only managers of this project can be made the lead. Add managers on the Members tab.',
    submit: 'Save changes',
    dueLocked:
      'A due date that is already set can only change through Extend due date, so it is recorded.',
    dueLockedClosed: 'The due date of a completed or canceled project cannot be extended.',
  },

  ready: {
    hint: 'All tasks are done — mark the project Completed',
    action: 'Mark Completed',
    confirmTitle: (name: string) => `Mark project '${name}' Completed?`,
    confirmBody:
      'The project will be Completed and will no longer be rated as off track. You can change the status again under Edit project.',
    label: 'Ready to close',
  },

  conditionReason: {
    pastDue: (days: number) => `${days} ${days === 1 ? 'day' : 'days'} past the due date`,
    importantOverdue: (count: number) =>
      `${count} important ${count === 1 ? 'task' : 'tasks'} overdue`,
    milestoneOverdue: (count: number) =>
      `${count} ${count === 1 ? 'milestone' : 'milestones'} missed`,
    overdueRatio: (late: number, active: number) =>
      `${late} of ${active} active ${active === 1 ? 'task' : 'tasks'} overdue`,
  },

  activityText: {
    someone: 'Someone',
    someoneElse: 'a member',
    deletedSuffix: '(deleted account)',
    // `2026-10-15` is shown as "15 Okt" / "15 Oct"; the year is added only when two dates differ in year.
    shortDate: (day: number, monthIndex: number, year: string | null) =>
      `${day} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][monthIndex] ?? ''}${year ? ` ${year}` : ''}`,
    created: 'created this project',
    updated: 'updated the project details',
    statusChanged: 'changed the project status',
    statusChangedTo: (status: string) => `changed the project status to ${status}`,
    leadChanged: (who: string) => `made ${who} the project lead`,
    trashed: 'moved the project to the Trash',
    restored: 'restored the project from the Trash',
    memberAdded: (who: string) => `added ${who} to the project`,
    memberAddedAs: (who: string, role: string) => `added ${who} to the project as ${role}`,
    memberRoleChanged: (who: string) => `changed ${who}'s role`,
    memberRoleChangedTo: (who: string, role: string) => `changed ${who}'s role to ${role}`,
    memberRemoved: (who: string) => `removed ${who} from the project`,
    deadlineExtended: (from: string, to: string) => `extended the due date ${from} → ${to}`,
    conditionOverridden: 'set the project condition manually',
    conditionOverriddenTo: (level: string) => `set the project condition manually to ${level}`,
    conditionCleared: 'cleared the manual project condition',
    changedProject: 'changed the project',
    phase: 'phase',
    milestone: 'milestone',
    plan: {
      created: (w: string) => `added ${w}`,
      added: (w: string) => `added ${w}`,
      updated: (w: string) => `updated ${w}`,
      moved: (w: string) => `moved ${w}`,
      reordered: (w: string) => `reordered ${w}`,
      deleted: (w: string) => `deleted ${w}`,
      removed: (w: string) => `deleted ${w}`,
      started: (w: string) => `started ${w}`,
      finished: (w: string) => `finished ${w}`,
      reached: (w: string) => `marked ${w} as reached`,
      unreached: (w: string) => `removed the reached mark from ${w}`,
    },
  },

  deadlineServer: {
    NOT_LATER: 'The new due date must be later than the current one. Pick a later date.',
    NO_DEADLINE: 'This project has no due date yet. Set one under Edit project first.',
    PROJECT_CLOSED:
      'The due date of a completed or canceled project cannot be extended. Change its status first.',
    NOT_ACTIVE: 'A manual condition can only be set on a running project.',
  },
} as const satisfies Messages<typeof projectPartsId>;
