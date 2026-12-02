/**
 * The session side of "Rekam rapat" without React: the dialog phases, the shared chunk store, the
 * session meta remembered in browser storage, and the finish step (send the rest, finish, one
 * resend + retry on CHUNKS_MISSING, then the gaps step).
 */
import type { RecordingView } from '~/lib/events-recordings-api';
import {
  finishLiveRecording,
  type LiveFinishRequest,
  type MissingChunks,
} from '~/lib/events-recordings-live-api';
import { describeApiError } from '~/lib/http';
import {
  type ChunkStore,
  createChunkStore,
  type StoredChunk,
} from '~/lib/live-recording/chunk-store';
import type { createUploadQueue } from '~/lib/live-recording/upload-queue';
import { type LiveSessionMeta, liveSessionKey, parseLiveSession } from './event-recordings.logic';

export type LivePhase =
  | { kind: 'consent' }
  | { kind: 'resume'; leftovers: number }
  /** `durationSeconds`: start to last chunk, the best length a finish from here can give. */
  | { kind: 'orphan'; sourceId: string; durationSeconds: number }
  | { kind: 'asking' }
  | { kind: 'denied' }
  | { kind: 'unsupported' }
  | { kind: 'recording' }
  | { kind: 'sending' }
  | { kind: 'halted'; message: string }
  | { kind: 'gaps'; missing: MissingChunks }
  | { kind: 'processing' }
  /** `resumable`: a session exists, so its leftovers can be sent again or it can be discarded. */
  | { kind: 'failed'; message: string; resumable: boolean };

export type LiveSession = {
  meta: LiveSessionMeta;
  queue: ReturnType<typeof createUploadQueue>;
  /** Why the queue halted, and the chunk the server refused for good. */
  halt: { error: unknown; chunk?: Pick<StoredChunk, 'kind' | 'seq'> };
  stream?: MediaStream;
  recorder?: { stop(): Promise<void> };
  startedAt: number;
  /** Discarded or left: a late `stopped` event must not finish the session. */
  abandoned: boolean;
};

const MS_PER_SECOND = 1000;

// One store per tab: its memory fallback (no IndexedDB) must outlive a closed and reopened dialog.
let sharedStore: ChunkStore | null = null;
/** The chunk store of this tab. */
export const chunkStore = () => {
  sharedStore ??= createChunkStore();
  return sharedStore;
};

/** The unfinished session this browser remembers for the event, if any. */
export function readMeta(eventId: string): LiveSessionMeta | null {
  try {
    return parseLiveSession(localStorage.getItem(liveSessionKey(eventId)));
  } catch {
    // Storage blocked (private window, site data off): no remembered session to resume.
    return null;
  }
}

/** Remembers (or forgets, with null) the event's unfinished session. */
export function writeMeta(eventId: string, meta: LiveSessionMeta | null): void {
  try {
    const key = liveSessionKey(eventId);
    if (meta) localStorage.setItem(key, JSON.stringify(meta));
    else localStorage.removeItem(key);
  } catch {
    // Storage blocked: the recording still works, only resuming after a reload is lost.
  }
}

/** Stops the microphone. */
export const stopTracks = (stream?: MediaStream) => {
  for (const t of stream?.getTracks() ?? []) t.stop();
};

/**
 * Finishes an open session of another tab or device with whatever reached the server
 * (`acceptGaps`; this browser holds none of its chunks).
 */
export async function finishWithSent(
  eventId: string,
  sourceId: string,
  durationSeconds: number,
): Promise<FinishOutcome> {
  try {
    const body = { pieces: 0, parts: 0, durationSeconds, acceptGaps: true };
    const res = await finishLiveRecording(eventId, sourceId, body);
    if (res.ok) return { kind: 'done', source: res.source };
    return { kind: 'stopped', phase: { kind: 'gaps', missing: res.missing } };
  } catch (err) {
    return {
      kind: 'stopped',
      phase: { kind: 'failed', message: describeApiError(err), resumable: false },
    };
  }
}

export type FinishOutcome =
  | { kind: 'done'; source: RecordingView }
  | { kind: 'stopped'; phase: LivePhase };

/**
 * Sends what is left and finishes the session; on success the queue is disposed and the meta
 * forgotten. Otherwise the phase to show: halted queue, gaps to accept, or a failure.
 */
export async function finishSession(
  eventId: string,
  s: LiveSession,
  acceptGaps: boolean,
): Promise<FinishOutcome> {
  const flush = async () => {
    await s.queue.resume();
    await s.queue.idle();
    return !s.queue.isHalted();
  };
  const halted = (): FinishOutcome => ({
    kind: 'stopped',
    phase: { kind: 'halted', message: describeApiError(s.halt.error) },
  });
  if (!(await flush())) return halted();
  const body: LiveFinishRequest = {
    pieces: s.meta.pieces,
    parts: s.meta.parts,
    durationSeconds: Math.round(s.meta.durationMs / MS_PER_SECOND),
    ...(acceptGaps ? { acceptGaps: true } : {}),
  };
  try {
    let res = await finishLiveRecording(eventId, s.meta.sourceId, body);
    // CHUNKS_MISSING: resend whatever the store still holds, then ask once more.
    if (!res.ok && !acceptGaps && (await flush())) {
      res = await finishLiveRecording(eventId, s.meta.sourceId, body);
    }
    if (!res.ok) {
      return s.queue.isHalted()
        ? halted()
        : { kind: 'stopped', phase: { kind: 'gaps', missing: res.missing } };
    }
    s.queue.dispose();
    writeMeta(eventId, null);
    return { kind: 'done', source: res.source };
  } catch (err) {
    return {
      kind: 'stopped',
      phase: { kind: 'failed', message: describeApiError(err), resumable: true },
    };
  }
}
