/** Persistence of assistant conversations and messages; every read is scoped to the owner. */
import {
  type AnyColumn,
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  lt,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { db } from '../db';
import {
  type AiConversation,
  type AiMessage,
  aiConversation,
  aiMessage,
} from '../db/schema.ai-assistant';
import type { AssistantLink } from './assistant.dto';

/** Longest conversation title, in characters. */
export const CONVERSATION_TITLE_MAX = 60;
/** Page size when the caller does not pass one. */
export const CONVERSATION_PAGE_DEFAULT = 20;
/** Largest page a caller may ask for. */
export const CONVERSATION_PAGE_MAX = 100;

/** One page of rows plus the cursor of the next page (null on the last page). */
export type Page<T> = { items: T[]; nextCursor: string | null };

const clampLimit = (n: number | undefined) =>
  Math.min(Math.max(Math.trunc(n ?? CONVERSATION_PAGE_DEFAULT), 1), CONVERSATION_PAGE_MAX);

/** Cursor = `<ISO time>|<id>`; null when malformed so callers fall back to the first page. */
function parseCursor(cursor: string | null | undefined): { at: string; id: string } | null {
  if (!cursor) return null;
  const i = cursor.indexOf('|');
  if (i < 1 || Number.isNaN(Date.parse(cursor.slice(0, i)))) return null;
  return { at: cursor.slice(0, i), id: cursor.slice(i + 1) };
}

/** Microsecond-exact UTC text of a timestamptz column, so cursors never skip rows that differ below a millisecond. */
const stamp = (col: SQL | AnyColumn) =>
  sql<string>`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Splits fetched rows (with their `cur` stamp) into a page and its next cursor. */
function toPage<T extends { id: string; cur: string }>(
  rows: T[],
  size: number,
): Page<Omit<T, 'cur'>> {
  const items = rows.slice(0, size);
  const last = items[items.length - 1];
  return {
    items: items.map(({ cur: _cur, ...rest }) => rest),
    nextCursor: rows.length > size && last ? `${last.cur}|${last.id}` : null,
  };
}

/** Title for a conversation: the first message trimmed, collapsed and cut to the limit. */
export function conversationTitle(firstMessage: string): string {
  const t = firstMessage.replace(/\s+/g, ' ').trim().slice(0, CONVERSATION_TITLE_MAX).trim();
  return t || 'Percakapan baru';
}

/** Creates a conversation titled after the first user message. */
export async function createConversation(
  userId: string,
  firstMessage: string,
): Promise<AiConversation> {
  const [row] = await db
    .insert(aiConversation)
    .values({ userId, title: conversationTitle(firstMessage) })
    .returning();
  return row as AiConversation;
}

/** The conversation when the user owns it, otherwise null. */
export async function getOwnConversation(
  userId: string,
  id: string,
): Promise<AiConversation | null> {
  const [row] = await db
    .select()
    .from(aiConversation)
    .where(and(eq(aiConversation.id, id), eq(aiConversation.userId, userId)));
  return row ?? null;
}

/** The user's conversations, newest activity first, cursor-paginated. */
export async function listConversations(
  userId: string,
  cursor?: string | null,
  limit?: number,
): Promise<Page<AiConversation>> {
  const size = clampLimit(limit);
  const c = parseCursor(cursor);
  const after = c
    ? or(
        lt(aiConversation.lastMessageAt, sql`${c.at}::timestamptz`),
        and(
          eq(aiConversation.lastMessageAt, sql`${c.at}::timestamptz`),
          lt(aiConversation.id, c.id),
        ),
      )
    : undefined;
  const rows = await db
    .select({ ...getTableColumns(aiConversation), cur: stamp(aiConversation.lastMessageAt) })
    .from(aiConversation)
    .where(and(eq(aiConversation.userId, userId), after))
    .orderBy(desc(aiConversation.lastMessageAt), desc(aiConversation.id))
    .limit(size + 1);
  return toPage(rows, size);
}

/** Messages of an owned conversation, oldest first; null when it is missing or not the user's. */
export async function listMessages(
  userId: string,
  conversationId: string,
  cursor?: string | null,
  limit?: number,
): Promise<Page<AiMessage> | null> {
  if (!(await getOwnConversation(userId, conversationId))) return null;
  const size = clampLimit(limit);
  const c = parseCursor(cursor);
  const after = c
    ? or(
        sql`${aiMessage.createdAt} > ${c.at}::timestamptz`,
        and(eq(aiMessage.createdAt, sql`${c.at}::timestamptz`), sql`${aiMessage.id} > ${c.id}`),
      )
    : undefined;
  const rows = await db
    .select({ ...getTableColumns(aiMessage), cur: stamp(aiMessage.createdAt) })
    .from(aiMessage)
    .where(and(eq(aiMessage.conversationId, conversationId), after))
    .orderBy(asc(aiMessage.createdAt), asc(aiMessage.id))
    .limit(size + 1);
  return toPage(rows, size);
}

/** Input of `insertMessage`; each `tools` entry is a tool name, optionally followed by the planner's args as JSON. */
export type NewMessage = {
  conversationId: string;
  role: 'user' | 'assistant';
  text: string;
  status?: 'ok' | 'error' | 'aborted';
  tools?: string[] | null;
  links?: AssistantLink[] | null;
};

/** Stores one message and returns it. */
export async function insertMessage(m: NewMessage): Promise<AiMessage> {
  const [row] = await db
    .insert(aiMessage)
    .values({
      conversationId: m.conversationId,
      role: m.role,
      content: m.text,
      status: m.status ?? 'ok',
      tools: m.tools ?? null,
      links: m.links ?? null,
    })
    .returning();
  return row as AiMessage;
}

/** Sets the final status (and optionally the text) of a message. */
export async function updateMessageStatus(
  id: string,
  status: 'ok' | 'error' | 'aborted',
  text?: string,
): Promise<void> {
  await db
    .update(aiMessage)
    .set(text === undefined ? { status } : { status, content: text })
    .where(eq(aiMessage.id, id));
}

/** Bumps `last_message_at` so the conversation sorts first and retention restarts. */
export async function touchConversation(id: string): Promise<void> {
  await db
    .update(aiConversation)
    .set({ lastMessageAt: sql`now()` })
    .where(eq(aiConversation.id, id));
}

/** Deletes an owned conversation with its messages; false when it is missing or not the user's. */
export async function deleteOwnConversation(userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(aiConversation)
    .where(and(eq(aiConversation.id, id), eq(aiConversation.userId, userId)))
    .returning({ id: aiConversation.id });
  return rows.length > 0;
}

/** The last `n` successful messages of a conversation, oldest first, for the prompt. */
export async function recentHistory(
  conversationId: string,
  n: number,
): Promise<Pick<AiMessage, 'role' | 'content'>[]> {
  const rows = await db
    .select({ role: aiMessage.role, content: aiMessage.content })
    .from(aiMessage)
    .where(and(eq(aiMessage.conversationId, conversationId), eq(aiMessage.status, 'ok')))
    .orderBy(desc(aiMessage.createdAt), desc(aiMessage.id))
    .limit(n);
  return rows.reverse();
}
