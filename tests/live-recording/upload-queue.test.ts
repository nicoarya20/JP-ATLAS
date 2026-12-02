import { describe, expect, test } from 'bun:test';
import { createChunkStore, type StoredChunk } from '../../app/lib/live-recording/chunk-store';
import {
  backoffMs,
  createUploadQueue,
  RETRY_BASE_MS,
  RETRY_MAX_MS,
} from '../../app/lib/live-recording/upload-queue';

const chunk = (kind: 'piece' | 'part', seq: number): StoredChunk => ({
  sourceId: 's1',
  kind,
  seq,
  blob: new Blob(['x']),
});
const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

function setup(send: (c: StoredChunk) => Promise<void>) {
  const store = createChunkStore(null);
  const sleeps: number[] = [];
  const halts: unknown[] = [];
  const queue = createUploadQueue({
    store,
    sourceId: 's1',
    send,
    sleep: async (ms) => void sleeps.push(ms),
    onHalt: (e) => halts.push(e),
  });
  return { store, queue, sleeps, halts };
}

describe('backoffMs', () => {
  test('doubles from the base and stops at the cap', () => {
    expect(backoffMs(0)).toBe(RETRY_BASE_MS);
    expect(backoffMs(1)).toBe(RETRY_BASE_MS * 2);
    expect(backoffMs(2)).toBe(RETRY_BASE_MS * 4);
    expect(backoffMs(20)).toBe(RETRY_MAX_MS);
  });
});

describe('upload queue', () => {
  test('sends each lane serially in seq order and clears the store after success', async () => {
    const sent: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { store, queue } = setup(async (c) => {
      sent.push(`${c.kind}${c.seq}`);
      if (c.seq === 5) await gate;
    });
    await queue.enqueue(chunk('piece', 5));
    await queue.enqueue(chunk('piece', 3));
    await queue.enqueue(chunk('piece', 1));
    await queue.enqueue(chunk('part', 0));
    expect(sent).toEqual(['piece5', 'part0']);
    release();
    await queue.idle();
    expect(sent.filter((s) => s.startsWith('piece'))).toEqual(['piece5', 'piece1', 'piece3']);
    expect(queue.unsent()).toEqual({ piece: 0, part: 0, total: 0 });
    expect(await store.list('s1')).toHaveLength(0);
  });

  test('retries network errors, 5xx and 429 with growing delays, then succeeds', async () => {
    const failures = [new TypeError('offline'), httpError(503), httpError(429)];
    let calls = 0;
    const { queue, sleeps, store } = setup(async () => {
      calls++;
      const f = failures.shift();
      if (f) throw f;
    });
    await queue.enqueue(chunk('piece', 0));
    await queue.idle();
    expect(calls).toBe(4);
    expect(sleeps).toEqual([backoffMs(0), backoffMs(1), backoffMs(2)]);
    expect(await store.list('s1')).toHaveLength(0);
  });

  test('keeps the blob in the store and reports unsent while retrying', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { queue, store } = setup(() => gate);
    await queue.enqueue(chunk('part', 0));
    expect(queue.unsent()).toEqual({ piece: 0, part: 1, total: 1 });
    expect(await store.list('s1')).toHaveLength(1);
    release();
    await queue.idle();
    expect(queue.unsent().total).toBe(0);
  });

  test('a 409 NOT_RECORDING halts without deleting the stored chunk', async () => {
    let calls = 0;
    const { queue, store, halts, sleeps } = setup(async () => {
      calls++;
      throw Object.assign(httpError(409), { code: 'NOT_RECORDING' });
    });
    await queue.enqueue(chunk('piece', 0));
    await queue.idle();
    expect(calls).toBe(1);
    expect(sleeps).toHaveLength(0);
    expect(queue.isHalted()).toBe(true);
    expect(halts).toHaveLength(1);
    expect(queue.unsent().total).toBe(1);
    expect(await store.list('s1')).toHaveLength(1);
  });

  test('retries 408 and 500 before counting the chunk as done', async () => {
    const failures = [httpError(408), httpError(500)];
    const { queue, store, halts } = setup(async () => {
      const f = failures.shift();
      if (f) throw f;
    });
    await queue.enqueue(chunk('part', 0));
    await queue.idle();
    expect(halts).toHaveLength(0);
    expect(await store.list('s1')).toHaveLength(0);
  });

  test('stops on another 4xx and keeps the blob; resume continues', async () => {
    let refuse = true;
    const { queue, store, halts } = setup(async () => {
      if (refuse) throw httpError(413);
    });
    await queue.enqueue(chunk('piece', 0));
    await queue.enqueue(chunk('part', 0));
    await queue.idle();
    expect(queue.isHalted()).toBe(true);
    expect(halts.length).toBeGreaterThan(0);
    expect((await store.list('s1')).length).toBe(2);
    refuse = false;
    await queue.resume();
    await queue.idle();
    expect(queue.unsent().total).toBe(0);
    expect(await store.list('s1')).toHaveLength(0);
  });

  test('drop gives up a refused chunk: out of the store, and the queue can finish', async () => {
    const { queue, store } = setup(async (c) => {
      if (c.kind === 'part') throw httpError(413);
    });
    await queue.enqueue(chunk('piece', 0));
    await queue.enqueue(chunk('part', 0));
    await queue.idle();
    expect(queue.isHalted()).toBe(true);
    await queue.drop({ kind: 'part', seq: 0 });
    expect(await store.list('s1')).toHaveLength(0);
    await queue.resume();
    await queue.idle();
    expect(queue.isHalted()).toBe(false);
    expect(queue.unsent().total).toBe(0);
  });

  test('enqueueing the same kind+seq twice sends it once', async () => {
    let calls = 0;
    const { queue } = setup(async () => void calls++);
    await queue.enqueue(chunk('piece', 0));
    await queue.enqueue(chunk('piece', 0));
    await queue.idle();
    expect(calls).toBe(1);
  });

  test('resume picks up what an earlier session left in the store', async () => {
    const sent: number[] = [];
    const { queue, store } = setup(async (c) => void sent.push(c.seq));
    await store.put(chunk('piece', 2));
    await store.put(chunk('piece', 1));
    await queue.resume();
    await queue.idle();
    expect(sent).toEqual([1, 2]);
  });
});
