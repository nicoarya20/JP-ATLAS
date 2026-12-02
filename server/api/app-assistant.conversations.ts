/** Conversation routes of the assistant: list, read messages and delete; own conversations only. */
import { Elysia } from 'elysia';
import {
  deleteOwnConversation,
  listConversations,
  listMessages,
} from '../assistant/assistant.conversations.repo';
import { tServer } from '../i18n/translate';
import { CursorQuery, IdParam } from './app-common';
import { appContext } from './app-context';

const HTTP_NOT_FOUND = 404;

export const assistantConversationsApi = new Elysia()
  .use(appContext)
  /** The caller's conversations, newest activity first: `{ items, nextCursor }`. */
  .get(
    '/conversations',
    ({ actor, query }) => listConversations(actor.user.id, query.cursor, query.limit),
    { query: CursorQuery },
  )
  /** Messages of one conversation, oldest first; 404 when it is not the caller's. */
  .get(
    '/conversations/:id/messages',
    async ({ actor, params, query, status, getLocale }) => {
      const page = await listMessages(actor.user.id, params.id, query.cursor, query.limit);
      return (
        page ??
        status(HTTP_NOT_FOUND, {
          error: tServer(await getLocale(), 'assistant').server.notFound,
          code: 'NOT_FOUND',
        })
      );
    },
    { params: IdParam, query: CursorQuery },
  )
  /** Deletes one conversation with its messages; 404 when it is not the caller's. */
  .delete(
    '/conversations/:id',
    async ({ actor, params, status, getLocale }) =>
      (await deleteOwnConversation(actor.user.id, params.id))
        ? { ok: true as const }
        : status(HTTP_NOT_FOUND, {
            error: tServer(await getLocale(), 'assistant').server.notFound,
            code: 'NOT_FOUND',
          }),
    { params: IdParam },
  );
