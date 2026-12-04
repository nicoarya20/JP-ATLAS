import { afterAll, afterEach, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { Principal } from '../../server/access/types';
import * as aiRun from '../../server/ai/ai.run';
import type { ChatRequest } from '../../server/ai/ai.stream.types';
import { listMessages } from '../../server/assistant/assistant.conversations.repo';
import type { AssistantLink } from '../../server/assistant/assistant.dto';
import { streamAssistantReply } from '../../server/assistant/assistant.service';
import { db } from '../../server/db';
import { aiConversation } from '../../server/db/schema';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

// A whole turn with the model stubbed: the prompt it receives, the SSE it sends and what is stored.
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'astsvc' });
const TASK_TITLE = 'astsvc-PM menagih teks'; // test-only
const USER_NAME = 'Budi Santoso'; // test-only
const FRIDAY = new Date('2026-12-04T03:00:00Z'); // test-only

let me: TestUser;
let taskId: string;
let taskNumber: number;
const conversations: string[] = [];

beforeAll(async () => {
  await cleaner.shared(async () => {
    me = await f.user({ role: 'member', name: USER_NAME });
    const project = await f.project({ lead: me });
    const t = await f.task({ project, creator: me, assignee: null, title: TASK_TITLE });
    taskId = t.id;
    taskNumber = t.number;
  });
});
afterEach(() => {
  spyOn(aiRun, 'runTool').mockRestore();
  spyOn(aiRun, 'runStream').mockRestore();
});
afterAll(async () => {
  for (const id of conversations) await db.delete(aiConversation).where(eq(aiConversation.id, id));
  await cleaner.flushAll();
});

const principal = (): Principal => ({ id: me.id, appRole: me.role, impersonating: false });

/** Runs one turn with a planner that picks `my_tasks` and a model that streams `chunks`. */
async function turn(chunks: string[]) {
  let request: ChatRequest | undefined;
  spyOn(aiRun, 'runTool').mockResolvedValue({
    value: { calls: [{ name: 'my_tasks', args: {} }] },
  } as Awaited<ReturnType<typeof aiRun.runTool>>);
  const fakeStream = async function* (_ctx: unknown, req: ChatRequest) {
    request = req;
    for (const text of chunks) yield { type: 'delta', text };
  };
  spyOn(aiRun, 'runStream').mockImplementation(fakeStream as unknown as typeof aiRun.runStream);
  const stream = streamAssistantReply({
    principal: principal(),
    userId: me.id,
    turnId: crypto.randomUUID(),
    conversationId: null,
    text: 'tugas saya apa saja?',
    signal: new AbortController().signal,
    userName: USER_NAME,
    now: FRIDAY,
  });
  const sse = await new Response(stream).text();
  const events = sse
    .split('\n\n')
    .filter(Boolean)
    .map((block) => ({
      event: /^event: (.*)$/m.exec(block)?.[1] ?? '',
      data: JSON.parse(/^data: (.*)$/m.exec(block)?.[1] ?? 'null'),
    }));
  const conversationId = events.find((e) => e.event === 'meta')?.data.conversationId as string;
  conversations.push(conversationId);
  return { request: request as ChatRequest, events, conversationId };
}

describe('assistant turn', () => {
  it('gives the model the date, the zone, the name and id, and the reason a task is mine', async () => {
    const { request } = await turn(['Halo']);
    expect(request.system).toContain('2026-12-04');
    expect(request.system).toContain('Jumat');
    expect(request.system).toContain(USER_NAME);
    expect(request.system).toContain(me.id);
    expect(request.system).toContain('"mine":"created_unassigned"');
  });

  it('streams the title once, stores the links and returns them from the history', async () => {
    const { events, conversationId } = await turn([
      '- [[tugas:',
      `${taskId}]] astsvc-PM `,
      'menagih teks. Tenggat besok.\n',
    ]);
    const text = events
      .filter((e) => e.event === 'delta')
      .map((e) => e.data.text)
      .join('');
    expect(text).toBe(`- ${TASK_TITLE}. Tenggat besok.\n`);
    const wanted: AssistantLink[] = [
      { kind: 'task', id: taskId, label: TASK_TITLE, href: `/app/tasks/${taskNumber}` },
    ];
    expect(events.find((e) => e.event === 'links')?.data).toEqual(wanted);
    expect(events.at(-1)?.event).toBe('done');
    const page = await listMessages(me.id, conversationId);
    const answer = page?.items.find((m) => m.role === 'assistant');
    expect(answer?.links).toEqual(wanted);
    expect(page?.items.find((m) => m.role === 'user')?.links).toBeNull();
  });
});
