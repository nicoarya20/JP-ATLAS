import { describe, expect, test } from 'bun:test';
import { createChunkStore, type StoredChunk } from '../../app/lib/live-recording/chunk-store';

const chunk = (sourceId: string, kind: 'piece' | 'part', seq: number): StoredChunk => ({
  sourceId,
  kind,
  seq,
  startMs: kind === 'piece' ? seq * 30_000 : undefined,
  blob: new Blob([`b${seq}`]),
});

/** Minimal IDBFactory: one object store, requests and transactions settle on a microtask. */
function fakeIdb(opts: { failOpen?: boolean } = {}) {
  const data = new Map<string, unknown>();
  const settle = (fn: () => void) => queueMicrotask(fn);
  const db = {
    createObjectStore: () => ({}),
    transaction() {
      const tx: Record<string, unknown> = {};
      const request = (run: () => unknown) => {
        const req: Record<string, unknown> = {};
        settle(() => {
          req.result = run();
          (tx.oncomplete as () => void)?.();
        });
        return req;
      };
      tx.objectStore = () => ({
        put: (v: unknown, k: string) => request(() => void data.set(k, v)),
        delete: (k: string) => request(() => void data.delete(k)),
        getAll: () => request(() => [...data.values()]),
      });
      return tx;
    },
  };
  const factory = {
    open() {
      const req: Record<string, unknown> = {};
      settle(() => {
        if (opts.failOpen) return (req.onerror as () => void)();
        req.result = db;
        (req.onupgradeneeded as () => void)?.();
        (req.onsuccess as () => void)();
      });
      return req;
    },
  };
  return { factory: factory as unknown as IDBFactory, data };
}

describe('chunk store in memory (no IndexedDB)', () => {
  test('lists one source ordered by kind then seq, and removes by key', async () => {
    const store = createChunkStore(null);
    await store.put(chunk('s1', 'piece', 1));
    await store.put(chunk('s1', 'part', 0));
    await store.put(chunk('s1', 'piece', 0));
    await store.put(chunk('s2', 'piece', 0));
    expect((await store.list('s1')).map((c) => `${c.kind}${c.seq}`)).toEqual([
      'part0',
      'piece0',
      'piece1',
    ]);
    await store.remove('s1', 'piece', 0);
    expect((await store.list('s1')).map((c) => `${c.kind}${c.seq}`)).toEqual(['part0', 'piece1']);
    expect(await store.list('s2')).toHaveLength(1);
  });

  test('putting the same key twice keeps one entry', async () => {
    const store = createChunkStore(null);
    await store.put(chunk('s1', 'piece', 0));
    await store.put(chunk('s1', 'piece', 0));
    expect(await store.list('s1')).toHaveLength(1);
  });
});

describe('chunk store on IndexedDB', () => {
  test('persists, lists and removes through the database', async () => {
    const { factory, data } = fakeIdb();
    const store = createChunkStore(factory);
    await store.put(chunk('s1', 'piece', 0));
    await store.put(chunk('s1', 'part', 3));
    expect(data.size).toBe(2);
    expect((await store.list('s1')).map((c) => c.seq)).toEqual([3, 0]);
    await store.remove('s1', 'part', 3);
    expect(data.size).toBe(1);
  });

  test('falls back to memory when the database cannot be opened', async () => {
    const store = createChunkStore(fakeIdb({ failOpen: true }).factory);
    await store.put(chunk('s1', 'piece', 0));
    expect(await store.list('s1')).toHaveLength(1);
    await store.remove('s1', 'piece', 0);
    expect(await store.list('s1')).toHaveLength(0);
  });
});
