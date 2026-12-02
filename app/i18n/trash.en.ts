/** English copy of the Trash page; must mirror trash.id.ts key for key. */

import type { trashId } from './trash.id';
import type { Messages } from './types';

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

export const trashEn = {
  page: {
    title: 'Trash',
    description: (n: number) => `Deleted items are kept for ${days(n)}, then gone for good`,
    tabsLabel: 'Types of items in Trash',
    summary: (items: number, n: number) =>
      `${items} ${items === 1 ? 'item' : 'items'} · deleted automatically after ${days(n)}`,
    loadFailed: 'Could not load Trash',
    more: 'Show more',
  },
  empty: {
    all: {
      title: 'Trash is empty',
      description: (n: number) =>
        `Deleted projects, tasks and events show up here and can be restored for ${days(n)}.`,
    },
    project: {
      title: 'No projects in Trash',
      description: 'Deleted projects show up here.',
    },
    task: {
      title: 'No tasks in Trash',
      description: 'Deleted tasks show up here and can still be restored.',
    },
    event: {
      title: 'No events in Trash',
      description: 'Deleted events show up here and can still be restored.',
    },
  },
  blocked: {
    restoreFirst: 'Restore the project first.',
    viewProject: 'View project',
    askManager: 'The project is in Trash. Ask a project manager to restore it first.',
  },
  row: { restore: 'Restore' },
  action: {
    restored: (name: string, tasks: number) =>
      `Project "${name}" restored with ${tasks} ${tasks === 1 ? 'task' : 'tasks'}.`,
    restoreFailed: 'Could not restore the project',
    eventRestored: (title: string) => `Event "${title}" restored.`,
    eventRestoreFailed: 'Could not restore the event',
    trashed: (name: string) => `Project "${name}" moved to Trash.`,
    trashFailed: 'Could not delete the project',
  },
  confirm: {
    menuItem: 'Delete project',
    title: (name: string) => `Delete project "${name}"?`,
    body: (tasks: number, until: string) =>
      `${tasks > 0 ? `${tasks} ${tasks === 1 ? 'task' : 'tasks'} in it will also move to Trash. ` : ''}You can restore this project from the Trash page until ${until}.`,
    confirmLabel: 'Delete project',
  },
  purge: {
    button: 'Delete permanently',
    title: (kind: string, name: string) => `Permanently delete ${kind} "${name}"?`,
    impactProject: (tasks: number, events: number) =>
      `This project will be permanently deleted along with its ${tasks} ${tasks === 1 ? 'task' : 'tasks'} and ${events} ${events === 1 ? 'event' : 'events'}.`,
    impactTask: 'This task, with its comments, checklist and history, will be permanently deleted.',
    impactEvent: 'This event, with its participants and notes, will be permanently deleted.',
    irreversible: "This can't be undone and the data can't be restored.",
    typeName: 'Type the exact name to confirm:',
    inputLabel: 'Item name',
    confirm: 'Delete permanently',
    done: (name: string) => `"${name}" permanently deleted from Trash.`,
    failed: 'Could not delete permanently',
  },
  view: {
    tabs: { all: 'All', project: 'Projects', task: 'Tasks', event: 'Events' },
    kinds: { project: 'Project', task: 'Task', event: 'Event' },
    noProject: 'No project',
    inTrash: '(in Trash)',
    deletedBy: (name: string) => `Deleted by ${name}`,
    deleterGone: 'Deleted by an account that no longer exists',
    daysLeft: (n: number) => `${days(n)} left`,
    cascade: (tasks: number, events: number) =>
      `Includes ${tasks} ${tasks === 1 ? 'task' : 'tasks'} and ${events} ${events === 1 ? 'event' : 'events'}`,
    project: (name: string) => `Project ${name}`,
    restore: (what: string) => `Restore ${what}`,
    purge: (what: string) => `Permanently delete ${what}`,
  },
  meta: { title: 'Trash' },
} satisfies Messages<typeof trashId>;
