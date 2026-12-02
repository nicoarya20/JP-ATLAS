/** English words of the task views; mirrors taskViews.id.ts key for key. */
import type { Messages } from './types';
import type { taskViewsId } from './taskViews.id';

export const taskViewsEn = {
  view: {
    label: 'Choose task view',
    tabel: 'Table',
    kanban: 'Kanban',
    gantt: 'Gantt',
  },
  kanban: {
    boardLabel: 'Task Kanban board',
    columnEmpty: 'No tasks yet',
    columnLoadFailed: (status) => `Could not load the ${status} column.`,
    columnCount: (n) => `${n} ${n === 1 ? 'task' : 'tasks'}`,
    columnPager: (status) => `${status} column pages`,
    dueIgnored: "The due date filter doesn't apply to this column.",
    steps: (done, total) => `${done}/${total}`,
    stepsLabel: (done, total) => `${done} of ${total} steps done`,
    kindLabel: (name) => `Type: ${name}`,
  },
  gantt: {
    regionLabel: 'Task timeline',
    rowsHeader: 'Task',
    today: 'Today',
    todayIn: (date) => `Red dashed line: today, ${date}.`,
    todayOut: (date) => `Today (${date}) is outside the range shown.`,
    scaleWeek: 'One column = one week.',
    scaleMonth: 'One column = one month.',
    scrollHint: 'Scroll sideways to see other dates.',
    legendTitle: 'What the bar colors mean',
    shapes:
      'Bar: from start to due date. Diamond: due date only. Short dashed bar: start date only.',
    overdueLegend: 'Red outline with a clock icon: overdue.',
    overdue: 'Overdue',
    nothingToDraw: 'No tasks with dates to draw yet.',
    nothingToDrawHint: 'Add a start or due date to a task so it appears on the timeline.',
    unscheduledTitle: 'No dates',
    unscheduledHint: 'These tasks have neither a start date nor a due date.',
    capped: (shown, total) => `Showing ${shown} of ${total} tasks. Narrow it down with filters.`,
    range: (from, to) => `${from} – ${to}`,
    dueOnly: (date) => `Due ${date}`,
    startOnly: (date) => `Starts ${date}, no due date`,
    barLabel: (title, from, to, status, late) =>
      `${title}: ${from} to ${to}. Status ${status}.${late ? ' Overdue.' : ''}`,
    dueLabel: (title, date, status, late) =>
      `${title}: due ${date}. Status ${status}.${late ? ' Overdue.' : ''}`,
    startLabel: (title, date, status) =>
      `${title}: starts ${date}, no due date. Status ${status}.`,
  },
} as const satisfies Messages<typeof taskViewsId>;
