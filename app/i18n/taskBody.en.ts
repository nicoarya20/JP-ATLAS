/** English wording of the task detail body; mirrors taskBody.id.ts key for key. */
import type { taskBodyId } from './taskBody.id';
import type { Messages } from './types';

export const taskBodyEn = {
  checklist: {
    title: 'Steps',
    progress: (done, total) => `${done}/${total}`,
    progressLabel: (done, total) => `${done} of ${total} steps done`,
    empty: 'No steps yet. Break this work into small steps to keep track of it.',
    emptyReadOnly: 'This task has no steps.',
    inputLabel: 'New step',
    inputPlaceholder: 'Write a step, e.g. "Order tiles"',
    add: 'Add step',
    full: (max) => `A task can have at most ${max} steps.`,
    toggleLabel: (text) => `Mark step "${text}"`,
    edit: 'Edit step text',
    save: 'Save text',
    cancel: 'Cancel',
    remove: 'Delete step',
    removeTitle: (text) => `Delete step "${text}"?`,
    removeBody: 'This will be permanently deleted.',
    addFailed: 'Could not add the step',
    changeFailed: 'Could not change the step',
    removeFailed: 'Could not delete the step',
    removed: 'Step deleted.',
  },
  timeline: {
    title: 'Comments & history',
    loading: 'Loading comments and history…',
    loadFailed: "Couldn't load comments and history. Try again.",
    retry: 'Try again',
    empty: 'No comments yet. Write the first comment for the team.',
    more: 'Load older',
    edited: 'edited',
    editComment: 'Edit comment',
    saveComment: 'Save comment',
    cancel: 'Cancel',
    deleteComment: 'Delete comment',
    deleteTitle: 'Delete this comment?',
    deleteBody: 'This will be permanently deleted.',
    moderateDeleteBody: (name) =>
      `The comment from ${name} will be permanently deleted for everyone. The history records the deletion.`,
    deleted: 'Comment deleted.',
    editFailed: 'Could not change the comment',
    deleteFailed: 'Could not delete the comment',
    commentMenu: 'More actions for this comment',
    by: (name) => name,
    formerMember: 'Former member',
  },
  comment: {
    label: 'Comment',
    placeholder: 'Write a comment for the team…',
    submit: 'Post comment',
    sent: 'Comment posted.',
    failed: 'Could not post the comment',
    counter: (n, max) => `${n}/${max}`,
    closed: 'This task was canceled, so new comments cannot be added.',
  },
  activity: {
    created: 'created this task',
    createdFromMeeting: (title, confirmedBy) =>
      `created this task from the meeting “${title}” (confirmed by ${confirmedBy})`,
    assignee_changed: 'changed the assignee',
    due_date_changed: (from, to) =>
      `changed the due date${from ? ` from ${from}` : ''}${to ? ` to ${to}` : ' (cleared)'}`,
    priority_changed: (from, to) =>
      `changed the priority${from ? ` from ${from}` : ''}${to ? ` to ${to}` : ''}`,
    phase_changed: (from, to) =>
      to
        ? `moved the task to the ${to} phase${from ? ` (from ${from})` : ''}`
        : `removed the task from its phase${from ? ` ${from}` : ''}`,
    started: 'started working on this task',
    unstarted: 'moved the task back to To do',
    completed: 'marked the task as done',
    reopened: 'reopened this task',
    canceled: 'canceled this task',
    uncanceled: 'restored this task',
    'comment.delete': 'deleted a comment',
    trashed: 'moved this task to the Trash',
    restored: 'restored this task from the Trash',
    fallback: 'changed this task',
    reason: (text) => `Reason: ${text}`,
    released: {
      member_removed: 'The assignee was removed from the project.',
      member_demoted: 'The assignee is now a Viewer in this project.',
    },
  },
  overdueHelp: {
    withDue: (due) =>
      `I need help with this task. It was due on ${due}, that date has passed, and it isn't done yet.`,
    withoutDue: "I need help with this task. The work isn't finished yet.",
  },
} as const satisfies Messages<typeof taskBodyId>;
