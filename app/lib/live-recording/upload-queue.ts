/**
 * Serial per-kind upload of buffered chunks with backoff; a chunk leaves the store only after the
 * sender resolves, i.e. a 2xx (the server answers 202/204 for a new chunk and 200/204 for a repeat).
 * 408, 429, 5xx and network errors are retried; any other 4xx (409 NOT_RECORDING included) halts the
 * queue and keeps the chunk in the store.
 */
import type { ChunkKind, ChunkStore, StoredChunk } from './chunk-store';

export const RETRY_BASE_MS = 1_000;
export const RETRY_MAX_MS = 30_000;
/** Statuses that mean "try again later" instead of "this chunk will never be accepted". */
const RETRYABLE_4XX = new Set([408, 429]);

/** Uploads one chunk: resolves on a 2xx, throws an error carrying `status` otherwise. */
export type ChunkSender = (chunk: StoredChunk) => Promise<void>;

export type UploadQueueOptions = {
  store: ChunkStore;
  sourceId: string;
  send: ChunkSender;
  /** Called once when a chunk is refused for good; the queue halts and keeps the blobs in the store. */
  onHalt?: (error: unknown, chunk: StoredChunk) => void;
  /** Called after every change of the unsent counts. */
  onChange?: (counts: UnsentCounts) => void;
  sleep?: (ms: number) => Promise<void>;
};

export type UnsentCounts = { piece: number; part: number; total: number };

/** Delay before retry number `attempt` (0-based): doubles from the base up to the cap. */
export function backoffMs(attempt: number): number {
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** attempt);
}

function statusOf(error: unknown): number | null {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : null;
}

/** True when sending the same chunk again cannot succeed, so the queue must stop. */
function isFatal(error: unknown): boolean {
  const status = statusOf(error);
  if (status === null) return false;
  return status >= 400 && status < 500 && !RETRYABLE_4XX.has(status);
}

/** Queue that persists each chunk first, then uploads pieces and parts as two independent serial lanes. */
export function createUploadQueue(opts: UploadQueueOptions) {
  const { store, sourceId, send, onHalt, onChange } = opts;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const lanes: Record<ChunkKind, StoredChunk[]> = { piece: [], part: [] };
  const running: Record<ChunkKind, boolean> = { piece: false, part: false };
  let halted = false;
  let disposed = false;
  let waiters: Array<() => void> = [];

  const counts = (): UnsentCounts => ({
    piece: lanes.piece.length,
    part: lanes.part.length,
    total: lanes.piece.length + lanes.part.length,
  });
  const changed = () => {
    onChange?.(counts());
    if (halted || counts().total === 0) {
      for (const wake of waiters) wake();
      waiters = [];
    }
  };

  async function drain(kind: ChunkKind) {
    if (running[kind]) return;
    running[kind] = true;
    let attempt = 0;
    while (!halted && !disposed && lanes[kind].length > 0) {
      const chunk = lanes[kind][0];
      try {
        await send(chunk);
      } catch (error) {
        if (isFatal(error)) {
          halted = true;
          onHalt?.(error, chunk);
          break;
        }
        await sleep(backoffMs(attempt++));
        continue;
      }
      attempt = 0;
      await store.remove(sourceId, chunk.kind, chunk.seq);
      lanes[kind] = lanes[kind].filter((c) => c !== chunk);
      changed();
    }
    running[kind] = false;
    changed();
  }

  const kick = () => {
    void drain('piece');
    void drain('part');
  };

  return {
    /** Persists the chunk, then queues it; repeating a kind+seq is ignored. */
    async enqueue(chunk: StoredChunk): Promise<void> {
      if (lanes[chunk.kind].some((c) => c.seq === chunk.seq)) return;
      await store.put(chunk);
      lanes[chunk.kind].push(chunk);
      lanes[chunk.kind].sort((a, b) => a.seq - b.seq);
      changed();
      kick();
    },
    /** Queues everything still in the store (after a reload or a CHUNKS_MISSING answer) and restarts a halted queue. */
    async resume(): Promise<void> {
      halted = false;
      for (const chunk of await store.list(sourceId)) {
        if (!lanes[chunk.kind].some((c) => c.seq === chunk.seq)) lanes[chunk.kind].push(chunk);
      }
      for (const lane of Object.values(lanes)) lane.sort((a, b) => a.seq - b.seq);
      changed();
      kick();
    },
    /** How many chunks are not yet confirmed by the server. */
    unsent: counts,
    /** Resolves when everything is sent or the queue halted; check `isHalted()` afterwards. */
    idle(): Promise<void> {
      if (halted || counts().total === 0) return Promise.resolve();
      return new Promise((resolve) => waiters.push(resolve));
    },
    isHalted: () => halted,
    /** Gives up on a chunk the server refused for good: it leaves its lane and the store. */
    async drop(chunk: Pick<StoredChunk, 'kind' | 'seq'>): Promise<void> {
      lanes[chunk.kind] = lanes[chunk.kind].filter((c) => c.seq !== chunk.seq);
      await store.remove(sourceId, chunk.kind, chunk.seq);
      changed();
    },
    /** Stops retrying; blobs stay in the store. */
    dispose(): void {
      disposed = true;
      changed();
      for (const wake of waiters) wake();
      waiters = [];
    },
  };
}
