import { afterAll, afterEach, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { Principal } from '../../server/access/types';
import * as aiRun from '../../server/ai/ai.run';
import type { ChatRequest } from '../../server/ai/ai.stream.types';
import { foldChatRequest } from '../../server/ai/ai.system-fold';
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
const WEEK_TITLE = 'astsvc-sabtu ini'; // test-only
const LATER_TITLE = 'astsvc-pekan depan'; // test-only
const USER_NAME = 'Budi Santoso'; // test-only
const FRIDAY = new Date('2026-12-04T03:00:00Z'); // test-only

let me: TestUser;
let taskId: string;
let taskNumber: number;
let projectId: string;
let projectName: string;
const conversations: string[] = [];

beforeAll(async () => {
  await cleaner.shared(async () => {
    me = await f.user({ role: 'member', name: USER_NAME });
    const project = await f.project({ lead: me });
    projectId = project.id;
    projectName = project.name;
    const t = await f.task({ project, creator: me, assignee: null, title: TASK_TITLE });
    taskId = t.id;
    taskNumber = t.number;
    await f.task({ project, creator: me, assignee: null, title: WEEK_TITLE, due: '2026-12-05' });
    await f.task({ project, creator: me, assignee: null, title: LATER_TITLE, due: '2026-12-09' });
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
async function turn(
  chunks: string[],
  end: 'done' | 'abort' | 'throw' = 'done',
  planArgs: Record<string, unknown> = {},
) {
  let request: ChatRequest | undefined;
  const ctrl = new AbortController();
  spyOn(aiRun, 'runTool').mockResolvedValue({
    value: { calls: [{ name: 'my_tasks', args: planArgs }] },
  } as Awaited<ReturnType<typeof aiRun.runTool>>);
  const fakeStream = async function* (_ctx: unknown, req: ChatRequest) {
    request = req;
    for (const text of chunks) yield { type: 'delta', text };
    if (end === 'abort') ctrl.abort();
    if (end === 'throw') throw new Error('provider down');
  };
  spyOn(aiRun, 'runStream').mockImplementation(fakeStream as unknown as typeof aiRun.runStream);
  const stream = streamAssistantReply({
    principal: principal(),
    userId: me.id,
    turnId: crypto.randomUUID(),
    conversationId: null,
    text: 'tugas saya apa saja?',
    signal: ctrl.signal,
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

const sentText = (events: { event: string; data: { text?: string } }[]) =>
  events
    .filter((e) => e.event === 'delta')
    .map((e) => e.data.text)
    .join('');

/** The stored assistant message of a conversation. */
async function storedAnswer(conversationId: string) {
  const page = await listMessages(me.id, conversationId);
  return page?.items.find((m) => m.role === 'assistant');
}

describe('assistant turn with split chunks', () => {
  it('strips a ** pair split across chunks', async () => {
    const { events } = await turn(['Ini *', '*pen', 'ting** ', 'ya.']);
    expect(sentText(events)).toBe('Ini penting ya.');
  });

  it('loses no text when the client aborts while a * is held', async () => {
    const { conversationId } = await turn(['Hasil 2*'], 'abort');
    const stored = await storedAnswer(conversationId);
    expect(stored?.status).toBe('aborted');
    expect(stored?.content).toBe('Hasil 2*');
  });

  it('writes the title once when it streamed on a plain line before the marker', async () => {
    const { events } = await turn([
      'Tugasmu: ',
      TASK_TITLE,
      ` [[tugas:`,
      `${taskId}]] jatuh tempo besok.`,
    ]);
    expect(sentText(events)).toBe(`Tugasmu: ${TASK_TITLE} jatuh tempo besok.`);
    expect(events.find((e) => e.event === 'links')?.data).toHaveLength(2);
  });

  it('writes the title once on a list line, whatever the chunk edges', async () => {
    const { events } = await turn([
      '- ',
      TASK_TITLE,
      ' ',
      `[[tugas:${taskId}]]`,
      '\n- 10 tugas lain.\n',
    ]);
    expect(sentText(events)).toBe(`- ${TASK_TITLE} \n- 10 tugas lain.\n`);
  });

  it('writes the title once when it follows the marker, and once when only the marker came', async () => {
    const after = await turn([`[[tugas:${taskId}]]`, ` ${TASK_TITLE}`, ' selesai.']);
    expect(sentText(after.events)).toBe(`${TASK_TITLE} selesai.`);
    const bare = await turn(['Kerjakan ', `[[tugas:${taskId}`, ']] dulu.']);
    expect(sentText(bare.events)).toBe(`Kerjakan ${TASK_TITLE} dulu.`);
  });

  it('keeps a held partial line in the stored text when the client aborts', async () => {
    const { conversationId } = await turn(['Lihat ', `[[tugas:${taskId}]] dan seb`], 'abort');
    const stored = await storedAnswer(conversationId);
    expect(stored?.status).toBe('aborted');
    expect(stored?.content).toBe(`Lihat ${TASK_TITLE} dan seb`);
    expect(stored?.links).toHaveLength(2);
  });

  it('keeps a held partial line in the stored text when the provider fails', async () => {
    const { conversationId, events } = await turn(
      ['Lihat ', `[[tugas:${taskId}]] dan seb`],
      'throw',
    );
    const stored = await storedAnswer(conversationId);
    expect(events.at(-1)?.event).toBe('error');
    expect(stored?.status).toBe('error');
    expect(stored?.content).toBe(`Lihat ${TASK_TITLE} dan seb`);
  });
});

describe('assistant turn in compatibility mode', () => {
  it('folds the KONTEKS block into the first user message when the slot sends no system prompt', async () => {
    const { request } = await turn(['Halo']);
    const folded = foldChatRequest(request);
    expect(folded.system).toBe('');
    const first = String(folded.messages[0]?.content);
    expect(first).toContain('KONTEKS:');
    expect(first).toContain(`id=${me.id}`);
    expect(first).toContain('2026-12-04');
  });
});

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
      { kind: 'project', id: projectId, label: projectName, href: `/app/projects/${projectId}` },
    ];
    expect(events.find((e) => e.event === 'links')?.data).toEqual(wanted);
    expect(events.at(-1)?.event).toBe('done');
    const page = await listMessages(me.id, conversationId);
    const answer = page?.items.find((m) => m.role === 'assistant');
    expect(answer?.links).toEqual(wanted);
    expect(page?.items.find((m) => m.role === 'user')?.links).toBeNull();
  });
});

describe('assistant turn with the planner filter', () => {
  it("hands only this week's rows to the model when the planner picks due=week", async () => {
    const { request } = await turn(['Halo'], 'done', { due: 'week' });
    expect(request.system).toContain(WEEK_TITLE);
    expect(request.system).not.toContain(LATER_TITLE);
    expect(request.system).not.toContain(TASK_TITLE);
  });

  it('stores the planner args beside the tool name', async () => {
    const { conversationId } = await turn(['Halo'], 'done', { due: 'week' });
    expect((await storedAnswer(conversationId))?.tools).toEqual(['my_tasks {"due":"week"}']);
  });

  it('sends the planner the tool schemas and the context line', async () => {
    const planner = spyOn(aiRun, 'runTool');
    await turn(['Halo']);
    const call = planner.mock.calls[0]?.[1] as { system: string; tool: { input_schema: unknown } };
    expect(call.system).toContain('2026-12-04');
    expect(call.system).toContain(`id=${me.id}`);
    expect(JSON.stringify(call.tool.input_schema)).toContain('"week"');
  });
});
