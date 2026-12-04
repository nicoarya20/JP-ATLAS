/** English copy of the Inbox page, the bell, the "Terlambat" (overdue) card and the card sentences; must mirror inbox.id.ts key for key. */
import type { inboxId } from './inbox.id';
import type { Messages } from './types';

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

export const inboxEn = {
  title: 'Inbox',
  description: 'All updates and requests for you',
  tabsLabel: 'Inbox contents',
  tabAction: (count: number) => `Needs your response (${count})`,
  tabInfo: 'Latest updates',
  loading: 'Loading Inbox',
  loadFailed: 'Could not load Inbox',
  retry: 'Reload',
  loadMore: 'Load more',
  unread: 'Unread',
  unknownSentence: 'There is a new update for you',
  emptyActionTitle: 'All clear',
  emptyActionBody: 'Nothing needs your response right now.',
  emptyActionButton: 'View latest updates',
  emptyInfoTitle: 'No updates yet',
  emptyInfoBody: 'Updates about your tasks, events and projects will appear here.',
  markAll: 'Mark all as read',
  markAllNone: 'All updates are already read',
  markAllDone: 'All updates marked as read.',
  markAllFailed: 'Could not mark as read',
  badCursor: 'The Inbox page was not recognized. Reload the Inbox from the start.',
  now: 'Just now',
  yesterday: 'Yesterday',
  minutesAgo: (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'} ago`,
  hoursAgo: (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'} ago`,
  leaveDays: (n: number) => days(n),
  groups: {
    today: 'Today',
    yesterday: 'Yesterday',
    older: 'Earlier',
  },
  bell: {
    label: (n: number, info = 0) => {
      const parts = [
        n > 0 ? `${n} ${n === 1 ? 'item needs' : 'items need'} your response` : null,
        info > 0 ? `${info} unread ${info === 1 ? 'update' : 'updates'}` : null,
      ].filter((part): part is string => part !== null);
      return parts.length > 0 ? `Inbox, ${parts.join(' and ')}` : 'Inbox';
    },
    badgeTooltip: (n: number) => `${n} ${n === 1 ? 'item needs' : 'items need'} your response.`,
    infoBadgeTooltip: (info: number) => `${info} unread ${info === 1 ? 'update' : 'updates'}.`,
  },
  overdue: {
    actionsLabel: 'Actions for an overdue task',
    complete: 'Already done',
    completeDone: (n: number) => `#${n} marked as done.`,
    completeFailed: 'Could not mark as done',
    reschedule: 'Reschedule',
    rescheduleTitle: (n: number) => `Reschedule #${n}`,
    rescheduleBody:
      'Choose a new due date and write the reason. The reason is added as a comment on the task.',
    newDue: 'New due date',
    datePlaceholder: 'Pick or type a date',
    reason: 'Reason',
    reasonPlaceholder: 'E.g. waiting for data from the client',
    dueRequired: 'Choose a new due date first.',
    dueInPast: 'The new due date cannot be before today.',
    reasonRequired: 'Write the reason so the team understands.',
    rescheduleConfirm: 'Save new due date',
    rescheduleDone: (date: string) => `Due date moved to ${date}.`,
    rescheduleFailed: 'Could not reschedule',
    reasonFailedTitle: 'Reason not sent',
    reasonFailed:
      'The due date was saved, but the reason could not be sent. Write it again in the task comments.',
    reasonComment: (date: string, reason: string) => `Due date moved to ${date}. Reason: ${reason}`,
    help: 'Ask for help',
    helpDone: (managers: number) =>
      managers > 0
        ? 'Help request sent to the project managers.'
        : 'Comment sent. There are no other managers to notify yet.',
    helpFailed: 'Could not ask for help',
    dueLine: (date: string, n: number) =>
      n > 0 ? `Due ${date} · ${days(n)} overdue` : `Due ${date}`,
  },
  notif: {
    task_assigned: {
      sentence: '{actor} assigned you #{number}',
      system: 'You were assigned #{number}',
      button: 'View task',
    },
    task_unassigned: {
      sentence: '{actor} changed the assignee of #{number}',
      system: 'You are no longer assigned to #{number}',
      button: 'View',
    },
    task_done: {
      sentence: '{actor} marked #{number} as done',
      system: '#{number} was marked as done',
      button: 'View',
    },
    task_commented: {
      sentence: '{actor} commented on #{number}',
      bundled: '{count} new comments on #{number}',
      system: 'New comment on #{number}',
      button: 'View',
    },
    task_changed: {
      sentence: '{actor} updated #{number}',
      bundled: '{count} changes to #{number}',
      system: '#{number} was updated',
      button: 'View',
    },
    project_member_added: {
      sentence: '{actor} added you to project {project}',
      system: 'You were added to project {project}',
      button: 'View',
    },
    project_role_changed: {
      sentence: '{actor} changed your role in project {project}',
      system: 'Your role in project {project} changed',
      button: 'View',
    },
    user_pending: {
      sentence: '{name} just signed up and is waiting for approval',
      system: '{name} just signed up and is waiting for approval',
      button: 'Open Users',
    },
    task_review_requested: {
      sentence: '{actor} asked you to review #{number}',
      system: 'You were asked to review #{number}',
      button: 'Review task',
    },
    task_review_fallback: {
      sentence: '#{number} is waiting for review',
      system: '#{number} is waiting for review',
      button: 'Review task',
    },
    task_returned: {
      sentence: '{actor} sent #{number} back for changes',
      system: '#{number} was sent back for changes',
      button: 'View task',
    },
    mention: {
      sentence: '{actor} mentioned you in #{number}',
      system: 'You were mentioned in #{number}',
      button: 'Reply',
    },
    task_overdue: {
      sentence: '#{number} is past its due date',
      system: '#{number} is past its due date',
      button: 'View task',
    },
    task_help_requested: {
      sentence: '{actor} asked for help with #{number}',
      system: 'Someone asked for help with #{number}',
      button: 'View task',
    },
    event_reminder: {
      sentence: 'Event reminder: {title}',
      system: 'Event reminder: {title}',
      button: 'View event',
    },
    event_invited: {
      sentence: '{actor} invited you to the event {title}',
      system: 'You were invited to the event {title}',
      button: 'View event',
    },
    event_changed: {
      sentence: '{actor} updated the event {title}',
      bundled: '{count} changes to the event {title}',
      system: 'The event {title} was updated',
      button: 'View event',
    },
    event_canceled: {
      sentence: '{actor} canceled the event {title}',
      system: 'The event {title} was canceled',
      button: 'View event',
    },
    event_transcript_ready: {
      sentence: 'The meeting transcript for {title} is ready',
      system: 'The meeting transcript for {title} is ready',
      button: 'Open notes',
    },
    leave_recorded: {
      sentence: 'Your leave was {outcome} by {actor}',
      system: 'Your leave was {outcome}',
      button: 'View availability',
    },
  },
  leaveOutcomes: {
    set: 'recorded',
    cleared: 'ended',
  },
} satisfies Messages<typeof inboxId>;
