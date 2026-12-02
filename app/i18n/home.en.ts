/** English copy of the Beranda (Home); must mirror home.id.ts key for key. */
import { plural } from './format';
import type { homeId } from './home.id';
import type { Messages } from './types';

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const tasks = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;

/** ", due in 16 days" or ", 2 days past its due date"; nothing for a project without a due date. */
function dueClause(dueIn: number | null): string {
  if (dueIn === null) return '';
  return dueIn < 0 ? `, ${days(-dueIn)} past its due date` : `, due in ${days(dueIn)}`;
}

export const homeEn = {
  title: 'Home',
  error: 'This section could not be loaded.',
  staleTitle: 'The latest data could not be loaded. What you see may be out of date.',
  retry: 'Try again',
  more: 'View all',
  welcome: {
    title: 'Your day at a glance',
    body: 'Your focus, agenda and project news are below. Start with what is most urgent.',
    greeting: {
      pagi: 'Good morning',
      siang: 'Good afternoon',
      sore: 'Good afternoon',
      malam: 'Good evening',
    },
    fallbackName: 'there',
  },
  briefing: {
    title: 'Daily summary',
    subtitle: 'What do I need to know today?',
    footnote: (time: string) => `Compiled automatically from project data · updated ${time}`,
  },
  counters: {
    unassigned: {
      label: 'Unassigned',
      hint: 'not assigned to anyone in the projects you manage',
    },
    inProgress: {
      label: 'In progress',
      hint: 'in progress in the projects you manage',
    },
    completed: { label: 'Completed', hint: 'completed in the projects you manage' },
    unit: 'tasks',
    notManager:
      'This card counts tasks in the projects you manage. You do not manage any projects yet.',
    noProject: 'This card counts tasks in the projects you manage. You are not in any project yet.',
  },
  focus: {
    title: 'My focus',
    subtitle: 'What should I work on now?',
    done: 'Done',
    start: 'Start working',
    review: 'Review',
    late: (n: number) => `${days(n)} overdue`,
    all: (n: number) => `View all tasks (${n})`,
    awaiting: (n: number) => `${n} awaiting review`,
    waitingReview: 'Waiting for your review',
    empty: 'No tasks are waiting for you. All clear.',
    emptyAction: 'View tasks',
    noProjectTitle: 'You are not in any project yet',
    noProjectHint: 'Ask an Admin or Project Manager to add you to a project.',
    completed: (title: string) => `"${title}" marked as done.`,
    started: (title: string) => `"${title}" started.`,
    failed: 'Could not update the task status',
    groups: {
      overdue: 'Overdue',
      today: 'Today',
      tomorrow: 'Tomorrow',
      week: 'This week',
      later: 'Later',
      none: 'No due date',
    },
  },
  done: {
    title: 'Completed this week',
    empty: 'No tasks completed this week yet.',
    more: (total: number) => `View all (${total})`,
  },
  ask: {
    title: 'Ask data',
    subtitle: 'Pick a question about your projects',
    note: 'Answers are compiled from your project data. Free-form questions are not available yet.',
    list: 'Questions',
  },
  agenda: {
    title: 'Agenda & projects',
    subtitle: 'What events are coming up? How are my projects doing?',
    today: 'Today',
    tomorrow: 'Tomorrow',
    empty: 'No events today or tomorrow.',
    emptyAction: 'View events',
    projects: 'My projects',
    noProjects: 'No active projects yet.',
    noProjectsHint: 'Projects you are part of that are in progress appear here.',
    due: (day: string) => `due ${day}`,
  },
  activity: {
    title: 'Latest activity',
    empty: 'No activity in your projects yet.',
  },
  server: {
    briefing: {
      nothing: 'Nothing urgent today.',
      overdueOne: (title: string, n: number) =>
        `1 task is overdue: "${title}" is ${days(n)} past its due date.`,
      overdueMany: (n: number, title: string, d: number) =>
        `${n} tasks are overdue, the longest being "${title}" (${days(d)} past its due date).`,
      review: (n: number) => `${tasks(n)} ${n === 1 ? 'is' : 'are'} waiting for your review.`,
      today: (taskCount: number, events: number) => {
        const parts = [
          taskCount > 0 ? tasks(taskCount) : null,
          events > 0 ? `${events} ${events === 1 ? 'event' : 'events'}` : null,
        ];
        return `Today you have ${parts.filter(Boolean).join(' and ')}.`;
      },
      attention: (name: string, late: boolean, reason: string | null) =>
        `Project "${name}" ${late ? 'is late' : 'needs attention'}${reason ? `: ${reason}` : ''}.`,
      readyToClose: ({ name, others }: { name: string; others: number }) =>
        others > 0
          ? `All tasks in project "${name}" and ${others} other ${others === 1 ? 'project are' : 'projects are'} done. Mark the project as Completed.`
          : `All tasks in project "${name}" are done. Mark the project as Completed.`,
    },
    askQuestions: {
      behind: 'Which project is falling behind?',
      stalled: 'Which task has been overdue the longest?',
      busiest: 'Who has the most tasks?',
    },
    ask: {
      noProjects: 'There are no active projects to compare yet.',
      behind: (name: string, done: number, total: number, dueIn: number | null) =>
        `${name} is the furthest behind: only ${done} of ${total} ${plural('en', total, { one: 'task', other: 'tasks' })} ${plural('en', done, { one: 'is', other: 'are' })} done${dueClause(dueIn)}.`,
      behindNoTasks: (name: string) => `${name} has no tasks yet, so it cannot be assessed.`,
      noStalled: 'No tasks are overdue. Everything is on schedule.',
      stalled: (title: string, project: string, n: number) =>
        `"${title}" (${project}) is ${days(n)} past its due date and not done yet.`,
      noBusiest: 'There are no active tasks with an assignee yet.',
      busiest: (name: string, n: number) =>
        `${name} has the most tasks: ${n} active ${n === 1 ? 'task' : 'tasks'}.`,
      tasks: (n: number) => tasks(n),
      noTasks: 'No tasks yet',
    },
    done: {
      me: 'You',
      nobody: 'No assignee yet',
      today: 'today',
      yesterday: 'yesterday',
    },
    names: {
      me: 'You',
      someone: 'Someone',
      former: 'Former member',
    },
    sentences: {
      comment: (who: string, title: string) => `${who} commented on "${title}"`,
      created: (who: string, title: string) => `${who} created task "${title}"`,
      started: (who: string, title: string) => `${who} started working on "${title}"`,
      unstarted: (who: string, title: string) => `${who} moved "${title}" back to not started`,
      completed: (who: string, title: string) => `${who} completed "${title}"`,
      reopened: (who: string, title: string) => `${who} reopened "${title}"`,
      canceled: (who: string, title: string) => `${who} canceled task "${title}"`,
      uncanceled: (who: string, title: string) => `${who} restored task "${title}"`,
      assignee_changed: (who: string, title: string) => `${who} changed the assignee of "${title}"`,
      due_date_changed: (who: string, title: string) => `${who} changed the due date of "${title}"`,
      priority_changed: (who: string, title: string) => `${who} changed the priority of "${title}"`,
      trashed: (who: string, title: string) => `${who} moved task "${title}" to Trash`,
      restored: (who: string, title: string) => `${who} restored task "${title}" from Trash`,
    },
    activityFallback: (who: string, title: string) => `${who} updated "${title}"`,
  },
} satisfies Messages<typeof homeId>;
