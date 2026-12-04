import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import {
  AssistantRequestError,
  assistantKeys,
  deleteConversation,
  getAssistantStatus,
  listConversations,
  listMessages,
} from '../app/lib/assistant-api';

let spy: ReturnType<typeof spyOn> | undefined;
afterEach(() => spy?.mockRestore());

function mockFetch(res: () => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  spy = spyOn(globalThis, 'fetch').mockImplementation((async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return res();
  }) as unknown as typeof fetch);
  return calls;
}

describe('assistant-api', () => {
  test('getAssistantStatus maps the status body', async () => {
    const calls = mockFetch(() =>
      Response.json({ enabled: true, limit: 20, used: 3, resetAt: '2026-12-02T00:00:00.000Z' }),
    );
    expect(await getAssistantStatus()).toEqual({
      enabled: true,
      limit: 20,
      used: 3,
      resetAt: '2026-12-02T00:00:00.000Z',
    });
    expect(calls[0].url).toBe('/api/app/assistant/status');
  });

  test('listConversations maps items and passes the cursor', async () => {
    const calls = mockFetch(() =>
      Response.json({
        items: [{ id: 'c1', title: 'Tugas', lastMessageAt: 'x', extra: 1 }],
        nextCursor: 'n2',
      }),
    );
    const page = await listConversations('a b');
    expect(page).toEqual({
      items: [{ id: 'c1', title: 'Tugas', lastMessageAt: 'x' }],
      nextCursor: 'n2',
    });
    expect(calls[0].url).toBe('/api/app/assistant/conversations?cursor=a%20b');
  });

  test('listConversations without a cursor has no query and a null nextCursor', async () => {
    const calls = mockFetch(() => Response.json({ items: [], nextCursor: null }));
    expect(await listConversations()).toEqual({ items: [], nextCursor: null });
    expect(calls[0].url).toBe('/api/app/assistant/conversations');
  });

  test('listMessages maps messages', async () => {
    const calls = mockFetch(() =>
      Response.json({
        items: [
          {
            id: 'm1',
            role: 'assistant',
            content: 'hai',
            status: 'done',
            createdAt: 't',
            links: [
              { kind: 'task', id: 't1', label: 'A', href: '/app/tasks/3' },
              { kind: 'task', id: 'x', label: 'B', href: 'https://evil.test/' },
            ],
          },
        ],
        nextCursor: null,
      }),
    );
    const page = await listMessages('c1', 'k');
    expect(page.items[0]).toEqual({
      id: 'm1',
      role: 'assistant',
      content: 'hai',
      status: 'done',
      links: [{ kind: 'task', id: 't1', label: 'A', href: '/app/tasks/3' }],
      createdAt: 't',
    });
    expect(calls[0].url).toBe('/api/app/assistant/conversations/c1/messages?cursor=k');
  });

  test('deleteConversation sends DELETE', async () => {
    const calls = mockFetch(() => new Response(null, { status: 204 }));
    await deleteConversation('c1');
    expect(calls[0].url).toBe('/api/app/assistant/conversations/c1');
    expect(calls[0].init?.method).toBe('DELETE');
  });

  test('throws AssistantRequestError with the server message on non-ok', async () => {
    mockFetch(() =>
      Response.json({ error: 'Asisten nonaktif.', code: 'AI_DISABLED' }, { status: 403 }),
    );
    const err = await getAssistantStatus().catch((e) => e);
    expect(err).toBeInstanceOf(AssistantRequestError);
    expect(err).toMatchObject({ status: 403, code: 'AI_DISABLED', message: 'Asisten nonaktif.' });
  });

  test('assistantKeys are prefixed by the shared root', () => {
    expect(assistantKeys.messages('c1').slice(0, 1)).toEqual([...assistantKeys.all]);
    expect(assistantKeys.messages('c1')).toEqual(['assistant', 'messages', 'c1']);
  });
});
