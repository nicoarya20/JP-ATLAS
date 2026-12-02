/** English copy for the Assistant drawer; must mirror assistant.id.ts key for key. */
import type { assistantId } from './assistant.id';
import type { Messages } from './types';

export const assistantEn = {
  title: 'Assistant',
  open: 'Open Assistant',
  newConversation: 'New conversation',
  loadMoreConversations: 'Load more',
  loadOlderMessages: 'Load earlier messages',
  noConversations: 'No conversations yet. Start by writing a question below.',
  intro:
    'Ask anything about your projects and tasks. The Assistant answers from the project data you can access.',
  placeholder: 'Write a question…',
  send: 'Send',
  stop: 'Stop',
  stopped: 'Stopped',
  retry: 'Try again',
  offTitle: 'The Assistant is turned off',
  offBody: 'An admin turned the Assistant off. Contact an admin if you need it.',
  quotaTitle: 'Daily message limit reached',
  loadFailed: 'Could not load Assistant data. Try again.',
  deleteConversation: 'Delete conversation',
  deleteTitle: 'Delete conversation?',
  deleteBody: 'This conversation will be permanently deleted',
  deleted: 'Conversation deleted.',
  deleteFailed: 'Could not delete the conversation. Try again.',
  cancel: 'Cancel',
  reasonOff: 'The Assistant is turned off.',
  reasonQuota: 'The daily message limit has been reached.',
  reasonEmpty: 'Write a message first.',
  reasonStreaming: 'Waiting for the answer to finish.',
  untitled: 'Untitled conversation',
  tomorrow: 'tomorrow',
  quotaMessage: (title: string, resetAt: string) => `${title}. Try again after ${resetAt}.`,
  usage: (used: number, limit: number) => `${used}/${limit} messages today`,
  connectionLost: 'Connection lost. Try again.',
  requestFailed: 'The request failed. Try again.',
  server: {
    emptyAnswer:
      'The assistant did not produce an answer. Try again or ask an admin to check the AI model.',
    unavailable: 'The assistant is unavailable right now. Try again in a moment.',
    quota: 'The AI quota for today is used up. Try again tomorrow.',
    notFound: 'Conversation not found.',
    internal: 'The assistant could not answer. Try again.',
    disabled: 'The assistant is not enabled yet. Ask an admin to set up an AI provider.',
  },
} satisfies Messages<typeof assistantId>;
