/**
 * State of "Rekam rapat" (live meeting recording): microphone → live session → recorder, every blob
 * buffered in the chunk store and uploaded by the queue; at the end the rest is sent and the session
 * finished (one resend + retry on CHUNKS_MISSING, then a gaps step). The session meta is remembered in
 * browser storage so a reload or a closed tab can still send the leftovers and finish.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { notify } from '~/components/ui/notify';
import { NAMESPACES, useLocale, useT } from '~/i18n';
import { deleteNoteRecording, type RecordingView } from '~/lib/events-recordings-api';
import {
  finishLiveRecording,
  type LiveFinishRequest,
  liveChunkSender,
  type MissingChunks,
  startLiveRecording,
} from '~/lib/events-recordings-live-api';
import { ApiError, describeApiError } from '~/lib/http';
import { type ChunkStore, createChunkStore } from '~/lib/live-recording/chunk-store';
import { pickMimeType, type RecorderEvent, startLiveRecorder } from '~/lib/live-recording/recorder';
import { createUploadQueue } from '~/lib/live-recording/upload-queue';
import { type LiveSessionMeta, liveSessionKey, parseLiveSession } from './event-recordings.logic';

export type LivePhase =
  | { kind: 'consent' }
  | { kind: 'resume'; leftovers: number }
  | { kind: 'orphan'; sourceId: string }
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

type Queue = ReturnType<typeof createUploadQueue>;
type Session = {
  meta: LiveSessionMeta;
  queue: Queue;
  /** Why the queue halted (a chunk refused for good). */
  halt: { error: unknown };
  stream?: MediaStream;
  recorder?: { stop(): Promise<void> };
  startedAt: number;
  /** Discarded or left: a late `stopped` event must not finish the session. */
  abandoned: boolean;
};

const MS_PER_SECOND = 1000;
const HTTP_NOT_FOUND = 404;

// One store per tab: its memory fallback (no IndexedDB) must outlive a closed and reopened dialog.
let sharedStore: ChunkStore | null = null;
const chunkStore = () => {
  sharedStore ??= createChunkStore();
  return sharedStore;
};

function readMeta(eventId: string): LiveSessionMeta | null {
  try {
    return parseLiveSession(localStorage.getItem(liveSessionKey(eventId)));
  } catch {
    // Storage blocked (private window, site data off): no remembered session to resume.
    return null;
  }
}

function writeMeta(eventId: string, meta: LiveSessionMeta | null): void {
  try {
    const key = liveSessionKey(eventId);
    if (meta) localStorage.setItem(key, JSON.stringify(meta));
    else localStorage.removeItem(key);
  } catch {
    // Storage blocked: the recording still works, only resuming after a reload is lost.
  }
}

const stopTracks = (stream?: MediaStream) => {
  for (const t of stream?.getTracks() ?? []) t.stop();
};

/** Drives the live recording dialog of one event; `onFinished` gets the row once transcription starts. */
export function useLiveRecording(
  eventId: string,
  opened: boolean,
  onFinished: (source: RecordingView) => void,
) {
  const locale = useLocale();
  const C = useT('eventRecordingLive');
  const [phase, setPhase] = useState<LivePhase>({ kind: 'consent' });
  const [elapsedMs, setElapsedMs] = useState(0);
  const [unsent, setUnsent] = useState(0);
  const [wakeLockOk, setWakeLockOk] = useState(true);
  const [wasHidden, setWasHidden] = useState(false);
  const [maxReached, setMaxReached] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const session = useRef<Session | null>(null);
  const wake = useRef<WakeLockSentinel | null>(null);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  const saveMeta = (s: Session) => writeMeta(eventId, s.meta);

  const openSession = (meta: LiveSessionMeta): Session => {
    const halt = { error: null as unknown };
    const queue = createUploadQueue({
      store: chunkStore(),
      sourceId: meta.sourceId,
      send: liveChunkSender(eventId, meta.sourceId),
      onChange: (c) => setUnsent(c.total),
      onHalt: (error) => {
        halt.error = error;
      },
    });
    const s: Session = { meta, queue, halt, startedAt: Date.now(), abandoned: false };
    session.current = s;
    return s;
  };

  const acquireWakeLock = useCallback(async () => {
    const wl = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!wl) {
      setWakeLockOk(false);
      return;
    }
    try {
      wake.current = await wl.request('screen');
    } catch {
      // Refused (battery saver, hidden tab): the permanent warning tells the reader to keep the screen on.
      setWakeLockOk(false);
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    const lock = wake.current;
    wake.current = null;
    lock?.release().catch(() => {
      // Already released by the browser when the tab was hidden: nothing left to free.
    });
  }, []);

  const finish = async (s: Session, acceptGaps: boolean) => {
    setPhase({ kind: 'sending' });
    const flush = async () => {
      await s.queue.resume();
      await s.queue.idle();
      return !s.queue.isHalted();
    };
    const halted = (): LivePhase => ({ kind: 'halted', message: describeApiError(s.halt.error) });
    if (!(await flush())) {
      setPhase(halted());
      return;
    }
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
        setPhase(s.queue.isHalted() ? halted() : { kind: 'gaps', missing: res.missing });
        return;
      }
      s.queue.dispose();
      session.current = null;
      writeMeta(eventId, null);
      setPhase({ kind: 'processing' });
      finishedRef.current(res.source);
    } catch (err) {
      setPhase({ kind: 'failed', message: describeApiError(err), resumable: true });
    }
  };

  const onEvent = (s: Session, ev: RecorderEvent) => {
    if (ev.kind === 'piece' || ev.kind === 'part') {
      void s.queue.enqueue({ sourceId: s.meta.sourceId, ...ev });
      const key = ev.kind === 'piece' ? 'pieces' : 'parts';
      s.meta = {
        ...s.meta,
        [key]: Math.max(s.meta[key], ev.seq + 1),
        durationMs: Date.now() - s.startedAt,
      };
      saveMeta(s);
    } else if (ev.kind === 'stopped') {
      s.meta = { ...s.meta, pieces: ev.pieces, parts: ev.parts, durationMs: ev.durationMs };
      saveMeta(s);
      stopTracks(s.stream);
      releaseWakeLock();
      if (s.abandoned) return;
      if (ev.reason === 'max-duration') setMaxReached(true);
      void finish(s, false);
    } else if (ev.kind === 'error') {
      stopTracks(s.stream);
      releaseWakeLock();
      setPhase({ kind: 'failed', message: NAMESPACES.errors[locale].generic, resumable: true });
    }
  };

  /** Asks for the microphone, opens the session and starts recording. */
  const start = async () => {
    const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    const mime =
      typeof MediaRecorder === 'undefined'
        ? null
        : pickMimeType((m) => MediaRecorder.isTypeSupported(m));
    if (!media?.getUserMedia || !mime) {
      setPhase({ kind: 'unsupported' });
      return;
    }
    setPhase({ kind: 'asking' });
    let stream: MediaStream;
    try {
      stream = await media.getUserMedia({ audio: true });
    } catch {
      // NotAllowedError / NotFoundError: either way the reader has to allow or plug in a microphone.
      setPhase({ kind: 'denied' });
      return;
    }
    try {
      const { source, resumed } = await startLiveRecording(eventId, { consent: true, mime });
      if (resumed) {
        // An open session this tab cannot continue (its recorder is gone): finish or discard it first.
        stopTracks(stream);
        if (readMeta(eventId)?.sourceId !== source.id) {
          setPhase({ kind: 'orphan', sourceId: source.id });
          return;
        }
        setPhase({ kind: 'resume', leftovers: (await chunkStore().list(source.id)).length });
        return;
      }
      const s = openSession({ sourceId: source.id, pieces: 0, parts: 0, durationMs: 0 });
      s.stream = stream;
      saveMeta(s);
      setElapsedMs(0);
      setWasHidden(false);
      setMaxReached(false);
      s.recorder = startLiveRecorder(stream, mime, (ev) => onEvent(s, ev));
      setPhase({ kind: 'recording' });
      void acquireWakeLock();
    } catch (err) {
      stopTracks(stream);
      setPhase({ kind: 'failed', message: describeApiError(err), resumable: false });
    }
  };

  /** Stops recording; the `stopped` event sends the rest and finishes. */
  const stop = () => void session.current?.recorder?.stop();

  /** Sends the leftovers of a remembered or halted session and finishes it. */
  const sendRest = (acceptGaps = false) => {
    const meta = session.current?.meta ?? readMeta(eventId);
    if (!meta) return;
    const s = session.current ?? openSession(meta);
    void finish(s, acceptGaps);
  };

  /** Deletes the session (and its buffered blobs); `sourceId` for a session of another tab. */
  const discard = async (sourceId?: string) => {
    const s = session.current;
    const sid = sourceId ?? s?.meta.sourceId ?? readMeta(eventId)?.sourceId;
    if (!sid) return;
    setDiscarding(true);
    if (s) {
      s.abandoned = true;
      await s.recorder?.stop();
      s.queue.dispose();
    }
    try {
      await deleteNoteRecording(eventId, sid);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === HTTP_NOT_FOUND)) {
        notify.error(C.cancelFailed, describeApiError(err));
        setDiscarding(false);
        if (s) setPhase({ kind: 'resume', leftovers: s.queue.unsent().total });
        return;
      }
    }
    const store = chunkStore();
    for (const c of await store.list(sid)) await store.remove(sid, c.kind, c.seq);
    if (readMeta(eventId)?.sourceId === sid) writeMeta(eventId, null);
    session.current = null;
    setDiscarding(false);
    setUnsent(0);
    setPhase({ kind: 'consent' });
    notify.success(C.cancelled);
  };

  // On opening: offer to finish a session this browser remembers, unless one is running here.
  useEffect(() => {
    if (!opened || session.current) return;
    const meta = readMeta(eventId);
    if (!meta) {
      setPhase((p) => (p.kind === 'processing' || p.kind === 'failed' ? { kind: 'consent' } : p));
      return;
    }
    let live = true;
    void chunkStore()
      .list(meta.sourceId)
      .then((left) => live && setPhase({ kind: 'resume', leftovers: left.length }));
    return () => {
      live = false;
    };
  }, [opened, eventId]);

  // The clock, and the wake lock again after the tab comes back (the browser drops it when hidden).
  const recording = phase.kind === 'recording';
  useEffect(() => {
    if (!recording) return;
    const tick = setInterval(() => {
      const s = session.current;
      if (s) setElapsedMs(Date.now() - s.startedAt);
    }, MS_PER_SECOND);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') setWasHidden(true);
      else void acquireWakeLock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [recording, acquireWakeLock]);

  // Leaving the page mid-meeting: keep the blobs and the meta, so reopening can finish the session.
  useEffect(
    () => () => {
      const s = session.current;
      if (!s) return;
      s.abandoned = true;
      void s.recorder?.stop();
      s.queue.dispose();
      stopTracks(s.stream);
      releaseWakeLock();
    },
    [releaseWakeLock],
  );

  return {
    phase,
    elapsedMs,
    unsent,
    wakeLockOk,
    wasHidden,
    maxReached,
    discarding,
    start,
    stop,
    sendRest,
    discard,
    reset: () => setPhase({ kind: 'consent' }),
  };
}
