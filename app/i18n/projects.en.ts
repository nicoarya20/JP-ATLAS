/** English copy for the project list, header, form and project-level toasts; mirrors projects.id.ts key for key. */
import type { projectsId } from './projects.id';
import type { Messages } from './types';

const LEAD = 'Lead';
const NOT_FOUND = 'Project not found, or you do not have access to it.';

export const projectsEn = {
  lead: LEAD,

  memberRole: {
    manager: 'Manager',
    member: 'Member',
    viewer: 'Viewer',
  },

  tabsLabel: 'Project sections',
  tabs: {
    summary: 'Summary',
    tasks: 'Tasks',
    phases: 'Phases',
    members: 'Members',
    activity: 'Activity',
  },

  header: {
    back: 'Back to projects',
    menuLabel: 'Project menu',
    edit: 'Edit project',
    due: 'Due date',
    noDue: 'No due date yet',
    noLead: 'Not assigned',
    status: 'Status',
    condition: 'Condition',
  },

  banner: {
    closed: (statusLabel: string) =>
      `This project is ${statusLabel.toLowerCase()}. You can still add new tasks.`,
    readOnly: 'You can only view this project.',
  },

  summary: {
    progressTitle: 'Progress',
    tasksLabel: 'Tasks completed',
    timeLabel: 'Time elapsed',
    timeUnknown: '—',
    timeUnknownHint: 'Set a start date and a due date to calculate the time elapsed.',
    timeOverrun: 'Past the due date',
    timeUsed: (percent: number) => `${percent}%`,
    datesStart: (date: string) => `Starts ${date}`,
    datesDue: (date: string) => `due ${date}`,
    datesLeft: (days: number) => `${days} ${days === 1 ? 'day' : 'days'} left`,
    datesDueToday: 'due today',
    datesLate: (days: number) => `${days} ${days === 1 ? 'day' : 'days'} overdue`,
    overdueNone: 'No overdue tasks.',
    overdueSome: (n: number) => `${n} ${n === 1 ? 'task is' : 'tasks are'} past the due date.`,
    highlightsTitle: 'Tasks that need attention',
    highlightsEmpty: 'No tasks to highlight yet.',
    highlightsEmptyHint: 'Overdue tasks, tasks due today, and high-priority tasks appear here.',
  },

  notFound: NOT_FOUND,

  action: {
    created: (name: string) => `Project "${name}" created.`,
    updated: 'Project changes saved.',
    statusChanged: (statusLabel: string) => `Project status changed to ${statusLabel}.`,
    memberAdded: (name: string) => `${name} added to the project.`,
    roleChanged: (name: string) => `${name}'s role changed.`,
    memberRemoved: (name: string) => `${name} removed from the project.`,
    createFailed: 'Could not create the project',
    updateFailed: 'Could not save the project',
    statusFailed: 'Could not change the project status',
    addMemberFailed: 'Could not add the member',
    changeRoleFailed: 'Could not change the role',
    removeMemberFailed: 'Could not remove the member',
  },

  confirm: {
    removeTitle: (name: string) => `Remove ${name}?`,
    removeBody: 'They will no longer be able to see this project.',
    removeLabel: 'Remove from project',
    roleTitle: (name: string) => `Change ${name}'s role?`,
    roleBody: (roleLabel: string) =>
      `Their new role: ${roleLabel}. Their access in the project changes too.`,
    roleLabel: 'Change role',
  },

  errors: {
    NOT_FOUND: NOT_FOUND,
    NOT_MANAGER: 'Only managers of this project can change it.',
    NOT_APP_ROLE: 'Only Admins and Project Managers can create projects.',
    LEAD_MUST_BE_MANAGER: `The ${LEAD.toLowerCase()} must have the Manager role in this project.`,
    LAST_MANAGER: 'A project needs at least one manager. Assign another manager first.',
    IS_LEAD: `This person is still the ${LEAD.toLowerCase()}. Make someone else the ${LEAD.toLowerCase()} first.`,
    PROJECT_IN_TRASH: 'This project is in the Trash. Restore it first.',
    IMPERSONATING: 'This action is disabled while you are impersonating another user.',
    ROLE_CANNOT_TRASH: 'Only Admins or Project Managers can delete projects.',
  },

  list: {
    title: 'Projects',
    description: 'The projects you follow and how they are going.',
    create: 'New project',
    tableLabel: 'Project list',
    gridLabel: 'Project cards',
    ganttLabel: 'Project timeline',
    searchLabel: 'Search projects',
    searchPlaceholder: 'Search project names…',
    scopeLabel: 'Show',
    scopeMine: 'My projects',
    scopeAll: 'All projects',
    statusLabel: 'Filter by status',
    statusAll: 'All',
    sortLabel: 'Sort',
    sortPrefix: 'Sort:',
    sortDue: 'Nearest due date',
    sortRecent: 'Recently updated',
    sortName: 'Name',
    colName: 'Project name',
    colStatus: 'Status',
    colCondition: 'Condition',
    colProgress: 'Progress',
    colDue: 'Due date',
    colLead: LEAD,
    noCondition: 'Condition is only calculated for running projects.',
    open: 'Open project',
    more: 'Show more',
    shown: (shown: number, total: number) =>
      `Showing ${shown} of ${total} ${total === 1 ? 'project' : 'projects'}`,
    loadFailed: 'Could not load projects',
  },

  view: {
    label: 'Choose project list view',
    list: { label: 'List', hint: 'List view' },
    grid: { label: 'Grid', hint: 'Card view' },
    gantt: { label: 'Gantt', hint: 'Timeline view (Gantt)' },
  },

  gantt: {
    rowsHeader: 'Project',
    today: 'Today',
    todayIn: (date: string) => `Red dashed line: today, ${date}.`,
    todayOut: (date: string) => `Today (${date}) is outside the range shown.`,
    scrollHint: 'Scroll sideways to see other months.',
    settledHidden:
      'Completed and Canceled projects are not shown in the Gantt. Choose the Completed status to see them.',
    legendTitle: 'What the bar colors mean',
    legendNoCondition: 'Projects without a condition use the color of their status.',
    dueOnlyLegend: 'Diamond: only a due date so far, no start date.',
    nothingToDraw: 'No projects have dates to draw yet.',
    nothingToDrawHint: 'Set a start date and a due date on a project to show it on the timeline.',
    unscheduledTitle: 'No dates yet',
    unscheduledHint: 'This project has no due date yet, so it cannot be drawn on the timeline.',
    onlyStart: (date: string) => `Only a start date so far: ${date}.`,
    range: (from: string, to: string) => `${from} – ${to}`,
    dueOnly: (date: string) => `Due ${date}`,
    barLabel: (name: string, from: string, to: string, status: string, progress: string) =>
      `${name}: ${from} to ${to}. Status ${status}. ${progress}`,
    dueLabel: (name: string, date: string, status: string) =>
      `${name}: due ${date}. Status ${status}.`,
    progress: (percent: number) => `${percent}% complete`,
    noTasks: 'No tasks yet',
  },

  empty: {
    mineTitle: 'You are not in any project yet.',
    mineBody: 'Projects you are a member of appear here. Other projects are under All projects.',
    mineAction: 'View all projects',
    creatorTitle: 'No projects yet.',
    creatorBody: 'Create your first project.',
    creatorAction: 'Create project',
    memberTitle: 'You are not in any project yet.',
    memberBody: 'Ask an admin or project manager to add you.',
    filteredTitle: 'No matching projects.',
    filteredBody: 'Change the search or status, or clear the filters.',
    filteredAction: 'Clear filters',
  },

  form: {
    title: 'New project',
    description:
      'Fill in the project details. Only the name is required; you can change the rest later.',
    back: 'Back to projects',
    forbidden: 'Only Admins and Project Managers can create projects.',
    name: 'Project name',
    namePlaceholder: 'Example: Kitchen renovation',
    nameRequired: 'Project name is required.',
    nameTooLong: (max: number) => `Project name can be at most ${max} characters.`,
    descriptionLabel: 'Description',
    descriptionHint: 'The goal of the project and anything the team should know.',
    descriptionTooLong: (max: number) => `Description can be at most ${max} characters.`,
    status: 'Initial status',
    priority: 'Priority',
    lead: LEAD,
    leadHint: `The ${LEAD.toLowerCase()} automatically gets the Manager role.`,
    startDate: 'Start date',
    dueDate: 'Due date',
    datePlaceholder: 'Pick or type a date',
    dueBeforeStart: 'The due date cannot be before the start date.',
    quickLabel: 'Quick-fill the due date from the start date',
    quick: { w1: '1 week', w2: '2 weeks', m1: '1 month', m3: '3 months' },
    submit: 'Create project',
    cancel: 'Cancel',
  },

  picker: {
    label: 'Members',
    hint: 'The project creator automatically becomes a Manager. Add others if needed.',
    search: 'Search people',
    searchPlaceholder: 'Type a name',
    nothingFound: 'No one with that name.',
    failed: 'Could not load the list of people. Try again in a moment.',
    roleOf: (name: string) => `${name}'s role`,
    remove: (name: string) => `Remove ${name} from the list`,
    you: '(You)',
  },

  statTiles: {
    label: 'Project summary',
    total: 'All projects',
    attention: 'Needs attention',
    unknown: '—',
    unknownHint: 'The numbers could not be loaded.',
  },

  tile: { tasksDone: 'Tasks completed', progress: 'Progress' },

  meta: {
    list: 'Projects',
    create: 'New project',
    members: 'Project members',
    edit: 'Edit project',
    fallback: 'Project',
    tasksOf: (name: string) => `Tasks of ${name}`,
    phasesOf: (name: string) => `Phases of ${name}`,
    activityOf: (name: string) => `Activity of ${name}`,
  },
} as const satisfies Messages<typeof projectsId>;
