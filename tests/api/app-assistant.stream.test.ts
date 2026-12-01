/**
 * Assistant POST /messages through the full `api.handle()` (apiErrorPlugin, rate limit, maintenance,
 * writeLimiter): SSE order and no buffering, client abort with its ledger row, empty answer,
 * mid-stream failure and maintenance. The AI layer is stubbed under the real `runStream`
 * (resolveChain + streamChat), so the usage ledger path is real.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from 'bun:test';
import { eq } from 'drizzle-orm';
import * as chainMod from '../../server/ai/ai.chain';
import * as policyMod from '../../server/ai/ai.policy.repo';
import * as resolveMod from '../../server/ai/ai.resolve';
import * as runMod from '../../server/ai/ai.run';
import * as streamMod from '../../server/ai/ai.stream';
import type { StreamEvent } from '../../server/ai/ai.stream.types';
import { AiUnavailableError, type ResolvedAi } from '../../server/ai/ai.types';
import { api } from '../../server/api';
import { EMPTY_ANSWER_MESSAGE } from '../../server/assistant/assistant.service';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiConversation, aiMessage, aiTurn, user } from '../../server/db/schema';
import { aiUsageEvent } from '../../server/db/schema.ai-usage';
import * as rolesMod from '../../server/roles';
import { upsertMaintenance } from '../../server/settings-maintenance';
import { testUser } from '../support/accounts';

type Sse = { event: string; data: Record<string, unknown> | unknown[] };
const rowA = testUser();
const A = { id: rowA.id as string, email: rowA.email as string };
const MODEL = `d2-stream-${crypto.randomUUID().slice(0, 8)}`;
const cfg: ResolvedAi = {
  adapter: 'openai_chat',
  source: 'env',
  slotId: null,
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'x-api-key',
  apiKey: 'k', // test-only
  baseUrl: 'http://127.0.0.1:1',
  model: MODEL,
  timeoutMs: 1000,
  maxTokens: 100,
};

/** What the stubbed provider stream does for the current test. */
let script: () => AsyncGenerator<StreamEvent> = async function* () {};
/** Signal the service handed to the provider stream (a real adapter stops when it fires). */
let seenSignal: AbortSignal | undefined;
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () => ({
    user: { approvalStatus: 'approved', ...A },
  })) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => 'member'),
  spyOn(resolveMod, 'aiAvailable').mockImplementation(async () => true),
  spyOn(policyMod, 'assistantDailyLimit').mockImplementation(async () => 50),
  spyOn(chainMod, 'resolveChain').mockImplementation(async () => [{ cfg, slotRole: 'primary' }]),
  spyOn(runMod, 'runTool').mockImplementation((async () => ({
    value: { calls: [] },
    cfg,
    usage: null,
  })) as unknown as typeof runMod.runTool),
  spyOn(streamMod, 'streamChat').mockImplementation((_cfg, _req, opts) => {
    seenSignal = opts.signal;
    return script();
  }),
];

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

function post(text: string, signal?: AbortSignal) {
  return api.handle(
    new Request('http://localhost/api/app/assistant/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal,
    }),
  );
}

/** Incremental SSE reader: `next()` resolves with the next whole event, or null at the end. */
function sseReader(res: Response) {
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const dec = new TextDecoder();
  let buf = '';
  const next = async (): Promise<Sse | null> => {
    for (;;) {
      const cut = buf.indexOf('\n\n');
      if (cut >= 0) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        const event = /^event: (.+)$/m.exec(block)?.[1] ?? '';
        const data = /^data: (.+)$/m.exec(block)?.[1] ?? 'null';
        return { event, data: JSON.parse(data) };
      }
      const { done, value } = await reader.read();
      if (done) return null;
      buf += dec.decode(value, { stream: true });
    }
  };
  const all = async () => {
    const out: Sse[] = [];
    for (let e = await next(); e; e = await next()) out.push(e);
    return out;
  };
  return { next, all, cancel: () => reader.cancel() };
}

async function poll<T>(read: () => Promise<T | null | undefined>): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const v = await read();
    if (v) return v;
    await Bun.sleep(20);
  }
  throw new Error('condition not met in time');
}

/** conversationId and turnId from a `meta` event. */
const idsOf = (e: Sse | null | undefined) => {
  const d = (e?.data ?? {}) as { conversationId?: string; turnId?: string };
  return { conversationId: d.conversationId ?? '', turnId: d.turnId ?? '' };
};
const messagesOf = async (conversationId: string) =>
  (await db.select().from(aiMessage).where(eq(aiMessage.conversationId, conversationId))).sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
const turnOf = async (turnId: string) =>
  (await db.select().from(aiTurn).where(eq(aiTurn.id, turnId)))[0];

beforeAll(async () => {
  await db.insert(user).values(rowA);
});
beforeEach(() => {
  script = async function* () {};
});
afterEach(async () => {
  // Cascade removes the messages; turns and ledger rows are removed per row below.
  await db.delete(aiConversation).where(eq(aiConversation.userId, A.id));
  await db.delete(aiTurn).where(eq(aiTurn.userId, A.id));
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.model, MODEL));
});
afterAll(async () => {
  for (const s of spies) s.mockRestore();
  await db.delete(user).where(eq(user.id, A.id));
  await upsertMaintenance({ enabled: false, message: null, allowRoles: null });
});

describe('SSE through api.handle', () => {
  test('streams meta, delta, links, done in order and is not buffered', async () => {
    const gate = deferred();
    script = async function* () {
      yield { type: 'delta', text: 'Halo ' };
      await gate.promise;
      yield { type: 'delta', text: 'dunia' };
      yield { type: 'usage', usage: { inputTokens: 3, outputTokens: 2 } };
      yield { type: 'done', finish: 'stop' };
    };
    const res = await post('Apa kabar?');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    // No compression plugin exists; the stream must still carry no content-encoding.
    expect(res.headers.get('content-encoding')).toBeNull();

    const sse = sseReader(res);
    const meta = await sse.next(); // arrives while the provider is still parked on the gate
    expect(meta?.event).toBe('meta');
    const { conversationId, turnId } = idsOf(meta);
    expect(conversationId).toBeTruthy();
    expect(turnId).toBeTruthy();
    const first = await sse.next();
    expect(first).toEqual({ event: 'delta', data: { text: 'Halo ' } });
    gate.resolve();
    const rest = await sse.all();
    expect(rest.map((e) => e.event)).toEqual(['delta', 'done']);
    expect(rest[0]?.data).toEqual({ text: 'dunia' });

    const msgs = await messagesOf(conversationId);
    expect(msgs.map((m) => [m.role, m.status, m.content])).toEqual([
      ['user', 'ok', 'Apa kabar?'],
      ['assistant', 'ok', 'Halo dunia'],
    ]);
    expect(msgs[1]?.tools).toEqual([]);
    expect((await turnOf(turnId))?.status).toBe('ok');
    const [conv] = await db
      .select()
      .from(aiConversation)
      .where(eq(aiConversation.id, conversationId));
    expect(conv?.lastMessageAt.getTime()).toBeGreaterThanOrEqual(conv?.createdAt.getTime() ?? 0);
    expect(conv?.title).toBe('Apa kabar?');
  });
});

describe('client abort', () => {
  test('stores the partial answer as aborted and still writes the ledger row', async () => {
    script = async function* () {
      yield { type: 'delta', text: 'sebagian' };
      // Parked like a slow provider; like a real adapter it throws once the signal fires.
      await new Promise<void>((resolve) => seenSignal?.addEventListener('abort', () => resolve()));
      throw new DOMException('aborted', 'AbortError');
    };
    const ac = new AbortController();
    const res = await post('Tolong ringkas', ac.signal);
    const sse = sseReader(res);
    const meta = await sse.next();
    const { conversationId, turnId } = idsOf(meta);
    expect((await sse.next())?.data).toEqual({ text: 'sebagian' });

    ac.abort();
    await sse.cancel().catch(() => undefined); // the aborted request may already have errored the reader

    const assistant = await poll(async () =>
      (await messagesOf(conversationId)).find((m) => m.role === 'assistant'),
    );
    expect(assistant.status).toBe('aborted');
    expect(assistant.content).toBe('sebagian');
    // ai_turn only allows admitted|ok|error, so an abort closes the turn as 'error'.
    const turn = await poll(async () => {
      const t = await turnOf(turnId);
      return t && t.status !== 'admitted' ? t : null;
    });
    expect(turn.status).toBe('error');

    const ledger = await poll(async () => {
      const rows = await db.select().from(aiUsageEvent).where(eq(aiUsageEvent.model, MODEL));
      return rows.find((r) => r.turnId === turnId);
    });
    expect(ledger).toMatchObject({ status: 'aborted', failureKind: null, feature: 'assistant' });
  });
});

describe('stream failures', () => {
  test('a stream with no text sends AI_EMPTY_ANSWER, no done, and stores an error message', async () => {
    script = async function* () {
      yield { type: 'usage', usage: { inputTokens: 4, outputTokens: 90 } };
      yield { type: 'done', finish: 'length' };
    };
    const events = await sseReader(await post('Halo')).all();
    expect(events.map((e) => e.event)).toEqual(['meta', 'error']);
    expect(events[1]?.data).toEqual({ code: 'AI_EMPTY_ANSWER', error: EMPTY_ANSWER_MESSAGE });
    expect(EMPTY_ANSWER_MESSAGE).toContain('Asisten tidak menghasilkan jawaban');
    const { conversationId, turnId } = idsOf(events[0]);
    const assistant = (await messagesOf(conversationId)).find((m) => m.role === 'assistant');
    expect(assistant).toMatchObject({ status: 'error', content: '' });
    expect((await turnOf(turnId))?.status).toBe('error');
  });

  test('a provider failure after a delta sends an error event and stores status error', async () => {
    script = async function* () {
      yield { type: 'delta', text: 'awal' };
      throw new AiUnavailableError('network');
    };
    const events = await sseReader(await post('Halo')).all();
    expect(events.map((e) => e.event)).toEqual(['meta', 'delta', 'error']);
    expect(events[2]?.data).toEqual({
      code: 'AI_UNAVAILABLE',
      error: 'Asisten sedang tidak bisa dihubungi. Coba lagi sebentar lagi.',
    });
    const { conversationId, turnId } = idsOf(events[0]);
    const assistant = (await messagesOf(conversationId)).find((m) => m.role === 'assistant');
    expect(assistant).toMatchObject({ status: 'error', content: 'awal' });
    expect((await turnOf(turnId))?.status).toBe('error');
  });
});

describe('maintenance', () => {
  test('answers the maintenance JSON instead of a stream and admits no turn', async () => {
    await upsertMaintenance({ enabled: true, message: 'Sedang upgrade', allowRoles: ['admin'] });
    try {
      const res = await post('Halo');
      expect(res.status).toBe(503);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(res.headers.get('content-type')).not.toContain('text/event-stream');
      expect(await res.json()).toMatchObject({ error: 'maintenance' });
      expect(await db.select().from(aiTurn).where(eq(aiTurn.userId, A.id))).toHaveLength(0);
    } finally {
      await upsertMaintenance({ enabled: false, message: null, allowRoles: null });
    }
  });
});
