/** English copy shared by every area; must mirror common.id.ts key for key. */
import type { commonId } from './common.id';
import type { Messages } from './types';

export const commonEn = {
  undo: 'Undo',
  cancel: 'Cancel',
  emptyFiltered: {
    title: 'No matching results',
    hint: 'Try changing or clearing the filters, then search again.',
    reset: 'Reset filters',
  },
  filter: {
    none: 'No active filters',
    active: (n: number) => `${n} active ${n === 1 ? 'filter' : 'filters'}`,
  },
  pagination: {
    label: 'List pages',
    range: (first: number, last: number, total: number, noun: string) =>
      `${first}–${last} of ${total} ${noun}`,
    page: (n: number) => `Page ${n}`,
    first: 'First page',
    previous: 'Previous page',
    next: 'Next page',
    last: 'Last page',
  },
  viewToggle: 'Choose view',
  members: {
    none: 'No members yet',
    others: (n: number) => `${n} more ${n === 1 ? 'member' : 'members'}`,
  },
  reason: {
    pickOne: 'Choose one of the reasons.',
    noteFor: (choice: string) => `Write a note for "${choice}".`,
    writeReason: 'Write the reason first.',
    reasonLabel: 'Reason',
    quickLabel: 'Quick reasons',
    note: 'Note',
    noteOptional: 'Note (optional)',
  },
  unsaved: {
    title: 'Discard changes?',
    body: 'Unsaved changes will be lost and cannot be recovered.',
    discard: 'Discard changes',
    stay: 'Keep editing',
  },
  progress: {
    noTasks: 'No tasks yet',
    doneOf: (done: number, total: number) =>
      `${done} of ${total} ${total === 1 ? 'task' : 'tasks'} done`,
    aria: (percent: number) => `Task progress ${percent}%`,
  },
  due: {
    today: 'today',
    tomorrow: 'tomorrow',
    later: (days: number) => `in ${days} days`,
    late: (days: number) => `${days} ${days === 1 ? 'day' : 'days'} overdue`,
  },
  time: {
    justNow: 'just now',
    relativeDay: { '-2': '2 days ago', '-1': 'yesterday', '1': 'tomorrow', '2': 'in 2 days' },
    unknown: 'Unknown',
    local: 'Local',
    unrecognized: 'Not recognised',
  },
  device: { desktop: 'Desktop', mobile: 'Mobile', tablet: 'Tablet', bot: 'Bot' },
  taskStatus: {
    todo: 'To do',
    in_progress: 'In progress',
    in_review: 'In review',
    done: 'Done',
    canceled: 'Canceled',
  },
  projectStatus: {
    draft: 'Draft',
    active: 'Active',
    on_hold: 'On hold',
    completed: 'Completed',
    canceled: 'Canceled',
  },
  priority: { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
  condition: { on_track: 'On track', at_risk: 'At risk', off_track: 'Off track' },
  taskKind: { task: 'Task', issue: 'Bug', idea: 'Idea' },
  taskLabel: {
    overdue: 'Overdue',
    awaiting_my_review: 'Awaiting my review',
    blocked: 'Blocked',
    stale: 'Stale',
    reopened: 'Reopened',
  },
  frame: {
    roleTooltip: (role: string) => `Role: ${role}`,
    maintenanceTitle: 'Maintenance mode is on',
    maintenanceBody: 'Regular visitors see the maintenance page. You can still use the console.',
    maintenanceLink: 'Turn off in Settings',
  },
  errorPage: {
    back: 'Go back',
    reload: 'Reload',
    signIn: 'Sign in',
    home: 'Go to Home',
    toApp: 'Go to the app',
    techDetail: 'Technical details (development only)',
    help: 'Need help? Sign in to your account, then contact an admin from the profile page.',
    kinds: {
      'not-found': {
        title: 'Page not found',
        description: 'The address you opened does not exist, has moved, or was mistyped.',
        hint: 'Check the address again or go back to the previous page.',
      },
      forbidden: {
        title: 'Access denied',
        description: 'Your account does not have permission to open this page.',
        hint: 'Sign in with an authorised account, or ask an admin to raise your role.',
      },
      unauthorized: {
        title: 'Sign-in required',
        description: 'Your session has expired or you are not signed in.',
        hint: 'Sign in again to continue.',
      },
      server: {
        title: 'Something went wrong',
        description: 'Something went wrong while loading this page. We have logged the error.',
        hint: 'Reload the page. If it keeps happening, report it with the reference code below.',
      },
      unavailable: {
        title: 'Service temporarily unavailable',
        description: 'The server is busy or under maintenance.',
        hint: 'Try again in a few moments.',
      },
      other: {
        title: 'The request could not be processed',
        description: 'The server rejected this request.',
        hint: 'Go back to the previous page and try again.',
      },
    },
  },
} satisfies Messages<typeof commonId>;
