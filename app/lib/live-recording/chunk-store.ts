/** IndexedDB buffer of recorded blobs not yet confirmed by the server; memory fallback without IndexedDB. */

export type ChunkKind = 'piece' | 'part';

export type StoredChunk = {
  sourceId: string;
  kind: ChunkKind;
  seq: number;
  /** Milliseconds since the recording began; only pieces have it. */
  startMs?: number;
  blob: Blob;
};

export type ChunkStore = {
  put(chunk: StoredChunk): Promise<void>;
  list(sourceId: string): Promise<StoredChunk[]>;
  remove(sourceId: string, kind: ChunkKind, seq: number): Promise<void>;
};

const DB_NAME = 'live-recording';
const STORE_NAME = 'chunks';
const keyOf = (sourceId: string, kind: ChunkKind, seq: number) => `${sourceId}|${kind}|${seq}`;

function idbOpen(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function idbRun<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  op: (s: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const req = op(tx.objectStore(STORE_NAME));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

/** Store backed by IndexedDB (`factory`, default the browser's), or by memory when it is missing or fails to open. */
export function createChunkStore(factory?: IDBFactory | null): ChunkStore {
  const idb =
    factory === undefined ? (globalThis as { indexedDB?: IDBFactory }).indexedDB : factory;
  const memory = new Map<string, StoredChunk>();
  let dbPromise: Promise<IDBDatabase | null> | null = null;

  const database = (): Promise<IDBDatabase | null> => {
    if (!idb) return Promise.resolve(null);
    // Opening fails in private windows or with blocked site data: the recording must go on from memory.
    dbPromise ??= idbOpen(idb).catch(() => null);
    return dbPromise;
  };

  return {
    async put(chunk) {
      const key = keyOf(chunk.sourceId, chunk.kind, chunk.seq);
      const db = await database();
      if (db) {
        try {
          await idbRun(db, 'readwrite', (s) => s.put(chunk, key));
          return;
        } catch {
          // Quota or a closed database: keep the blob in memory instead of losing it.
        }
      }
      memory.set(key, chunk);
    },
    async list(sourceId) {
      const db = await database();
      let stored: StoredChunk[] = [];
      if (db) {
        try {
          stored = await idbRun<StoredChunk[]>(db, 'readonly', (s) => s.getAll());
        } catch {
          stored = [];
        }
      }
      const all = [...stored, ...memory.values()].filter((c) => c.sourceId === sourceId);
      return all.sort((a, b) => a.kind.localeCompare(b.kind) || a.seq - b.seq);
    },
    async remove(sourceId, kind, seq) {
      const key = keyOf(sourceId, kind, seq);
      memory.delete(key);
      const db = await database();
      if (!db) return;
      try {
        await idbRun(db, 'readwrite', (s) => s.delete(key));
      } catch (err) {
        throw new Error(
          `Failed to remove ${kind} ${seq} of ${sourceId} from the chunk store: ${String(err)}`,
        );
      }
    },
  };
}
