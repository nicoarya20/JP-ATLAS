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
import type { startLiveRecorder } from '~/lib/live-recording/recorder';
import { pickMimeType } from '~/lib/live-recording/recorder';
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
  | { kind: 'paused' }
  | { kind: 'sending' }
  | { kind: 'halted'; message: string }
  | { kind: 'gaps'; missing: MissingChunks }
  | { kind: 'processing' }
  /** `resumable`: a session exists, so its leftovers can be sent again or it can be discarded. */
  | { kind: 'failed'; message: string; resumable: boolean };

/** Controls of a running recorder: stop, pause, resume and the recorded time. */
export type LiveRecorder = ReturnType<typeof startLiveRecorder>;

export type LiveSession = {
  meta: LiveSessionMeta;
  queue: ReturnType<typeof createUploadQueue>;
  /** Why the queue halted, and the chunk the server refused for good. */
  halt: { error: unknown; chunk?: Pick<StoredChunk, 'kind' | 'seq'> };
  stream?: MediaStream;
  recorder?: LiveRecorder;
  startedAt: number;
  /** Discarded or left: a late `stopped` event must not finish the session. */
  abandoned: boolean;
  /** A refused chunk was skipped while recording: the finish accepts the gap. */
  acceptGaps?: boolean;
};

/** A finished recording whose text still has to be inserted into the notes of its event. */
export type PendingInsert = { sourceId: string; at: number; title?: string };

const MS_PER_SECOND = 1000;
const PENDING_KEY = 'live-recording-pending';
/** A pending insert older than this is forgotten (the reader never came back). */
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;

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

/** Pending transcript inserts by event id; entries older than 24 h are left out. */
export function readPending(now = Date.now()): Record<string, PendingInsert> {
  const out: Record<string, PendingInsert> = {};
  try {
    const all = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}') as Record<string, unknown>;
    for (const [eventId, v] of Object.entries(all)) {
      const e = v as Partial<PendingInsert> | null;
      if (
        typeof e?.sourceId === 'string' &&
        typeof e.at === 'number' &&
        now - e.at < PENDING_TTL_MS
      )
        out[eventId] = {
          sourceId: e.sourceId,
          at: e.at,
          title: typeof e.title === 'string' ? e.title : undefined,
        };
    }
  } catch {
    // Storage blocked or garbled: nothing pending, the recording list still has the transcript.
  }
  return out;
}

/** Remembers (or forgets, with null) the transcript insert still owed to the event. */
export function writePending(eventId: string, entry: PendingInsert | null): void {
  const all = readPending();
  if (entry) all[eventId] = entry;
  else delete all[eventId];
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: the transcript is still in the recording list, only the auto-insert is lost.
  }
}

/** Forgets every pending insert (sign-out: the next account must not inherit them). */
export function clearAllPending(): void {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage blocked: nothing was remembered in the first place.
  }
}

/** Removes the buffered blobs of a session from the chunk store. */
export async function purgeChunks(sourceId: string): Promise<void> {
  const store = chunkStore();
  for (const c of await store.list(sourceId)) await store.remove(sourceId, c.kind, c.seq);
}

/** The microphone and the container to record in, or why neither is possible. */
export async function openMicrophone(): Promise<
  { stream: MediaStream; mime: string } | 'unsupported' | 'denied'
> {
  const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  const mime =
    typeof MediaRecorder === 'undefined'
      ? null
      : pickMimeType((m) => MediaRecorder.isTypeSupported(m));
  if (!media?.getUserMedia || !mime) return 'unsupported';
  try {
    return { stream: await media.getUserMedia({ audio: true }), mime };
  } catch {
    // NotAllowedError / NotFoundError: either way the reader has to allow or plug in a microphone.
    return 'denied';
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
