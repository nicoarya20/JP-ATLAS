import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import {
  CONVERSATION_TITLE_MAX,
  conversationTitle,
  createConversation,
  deleteOwnConversation,
  getOwnConversation,
  insertMessage,
  listConversations,
  listMessages,
  recentHistory,
  touchConversation,
  updateMessageStatus,
} from '../../server/assistant/assistant.conversations.repo';
import { db } from '../../server/db';
import { aiConversation, aiMessage, user } from '../../server/db/schema';
import { testUser } from '../support/accounts';

const a = testUser();
const b = testUser();
const A = a.id as string;
const B = b.id as string;

beforeAll(async () => {
  await db.insert(user).values([a, b]);
});
afterAll(async () => {
  // Cascade removes conversations and messages.
  await db.delete(user).where(eq(user.id, A));
  await db.delete(user).where(eq(user.id, B));
});

describe('conversations', () => {
  test('title is trimmed, collapsed and capped', async () => {
    expect(conversationTitle('  halo\n\n  dunia  ')).toBe('halo dunia');
    expect(conversationTitle('x'.repeat(200)).length).toBe(CONVERSATION_TITLE_MAX);
    const c = await createConversation(A, `  ${'y'.repeat(100)}`);
    expect(c.title.length).toBe(CONVERSATION_TITLE_MAX);
  });

  test('only the owner can read or delete', async () => {
    const c = await createConversation(A, 'private');
    expect(await getOwnConversation(B, c.id)).toBeNull();
    expect(await getOwnConversation(A, c.id)).not.toBeNull();
    expect(await listMessages(B, c.id)).toBeNull();
    expect(await deleteOwnConversation(B, c.id)).toBe(false);
    expect(await getOwnConversation(A, c.id)).not.toBeNull();
    expect(await deleteOwnConversation(A, c.id)).toBe(true);
    expect(await getOwnConversation(A, c.id)).toBeNull();
  });

  test('delete cascades to messages', async () => {
    const c = await createConversation(A, 'cascade');
    const m = await insertMessage({ conversationId: c.id, role: 'user', text: 'hi' });
    await deleteOwnConversation(A, c.id);
    const rows = await db.select().from(aiMessage).where(eq(aiMessage.id, m.id));
    expect(rows.length).toBe(0);
  });

  test('list is paginated newest first, without gaps or repeats, and own only', async () => {
    const owner = testUser();
    const O = owner.id as string;
    await db.insert(user).values(owner);
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await createConversation(O, `c${i}`)).id);
    await createConversation(A, 'someone else');
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const p = await listConversations(O, cursor, 2);
      seen.push(...p.items.map((c) => c.id));
      cursor = p.nextCursor;
      pages++;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toEqual([...ids].reverse());
    await db.delete(user).where(eq(user.id, O));
  });

  test('touch moves a conversation to the top', async () => {
    const owner = testUser();
    const O = owner.id as string;
    await db.insert(user).values(owner);
    const first = await createConversation(O, 'first');
    await createConversation(O, 'second');
    await touchConversation(first.id);
    const p = await listConversations(O);
    expect(p.items[0]?.id).toBe(first.id);
    await db.delete(user).where(eq(user.id, O));
  });
});

describe('messages', () => {
  test('paginates oldest first and keeps tool names only', async () => {
    const c = await createConversation(A, 'msgs');
    for (let i = 0; i < 5; i++) {
      await insertMessage({
        conversationId: c.id,
        role: i % 2 ? 'assistant' : 'user',
        text: `m${i}`,
        tools: i % 2 ? ['list_tasks'] : null,
      });
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const p = await listMessages(A, c.id, cursor, 2);
      expect(p).not.toBeNull();
      seen.push(...(p?.items.map((m) => m.content) ?? []));
      cursor = p?.nextCursor ?? null;
    } while (cursor);
    expect(seen).toEqual(['m0', 'm1', 'm2', 'm3', 'm4']);
    const all = await listMessages(A, c.id);
    expect(all?.items[1]?.tools).toEqual(['list_tasks']);
  });

  test('updateMessageStatus and recentHistory (ok only, oldest first, capped)', async () => {
    const c = await createConversation(A, 'history');
    await insertMessage({ conversationId: c.id, role: 'user', text: 'q1' });
    const bad = await insertMessage({
      conversationId: c.id,
      role: 'assistant',
      text: '',
      status: 'error',
    });
    await insertMessage({ conversationId: c.id, role: 'user', text: 'q2' });
    const part = await insertMessage({
      conversationId: c.id,
      role: 'assistant',
      text: 'par',
      status: 'ok',
    });
    await updateMessageStatus(part.id, 'aborted', 'partial');
    const h = await recentHistory(c.id, 5);
    expect(h.map((m) => m.content)).toEqual(['q1', 'q2']);
    expect((await recentHistory(c.id, 1)).map((m) => m.content)).toEqual(['q2']);
    const [row] = await db.select().from(aiMessage).where(eq(aiMessage.id, part.id));
    expect(row?.status).toBe('aborted');
    expect(row?.content).toBe('partial');
    expect(bad.status).toBe('error');
    await db.delete(aiConversation).where(eq(aiConversation.id, c.id));
  });
});
