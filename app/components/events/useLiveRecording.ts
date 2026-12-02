/**
 * State of "Rekam rapat" (live meeting recording): microphone → live session → recorder, every blob
 * buffered in the chunk store and uploaded by the queue; at the end the rest is sent and the session
 * finished (`live-recording.session.ts`). The session meta is remembered in browser storage so a
 * reload or a closed tab can still send the leftovers and finish; the wake lock is `useLiveWakeLock`.
 */
import { useEffect, useRef, useState } from 'react';
import { notify } from '~/components/ui/notify';
import { NAMESPACES, useLocale, useT } from '~/i18n';
import { deleteNoteRecording, type RecordingView } from '~/lib/events-recordings-api';
import { liveChunkSender, startLiveRecording } from '~/lib/events-recordings-live-api';
import { ApiError, describeApiError } from '~/lib/http';
import { pickMimeType, type RecorderEvent, startLiveRecorder } from '~/lib/live-recording/recorder';
import { createUploadQueue } from '~/lib/live-recording/upload-queue';
import { type LiveSessionMeta, sentDurationSeconds } from './event-recordings.logic';
import {
  chunkStore,
  type FinishOutcome,
  finishSession,
  finishWithSent,
  type LivePhase,
  type LiveSession,
  readMeta,
  stopTracks,
  writeMeta,
} from './live-recording.session';
import { useLiveWakeLock } from './useLiveWakeLock';

export type { LivePhase };

const MS_PER_SECOND = 1000;
const HTTP_NOT_FOUND = 404;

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
  const [maxReached, setMaxReached] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const session = useRef<LiveSession | null>(null);
  const recording = phase.kind === 'recording';
  const screen = useLiveWakeLock(recording);
  const { acquire: acquireWakeLock, release: releaseWakeLock } = screen;
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  const saveMeta = (s: LiveSession) => writeMeta(eventId, s.meta);

  const openSession = (meta: LiveSessionMeta): LiveSession => {
    const halt: LiveSession['halt'] = { error: null };
    const queue = createUploadQueue({
      store: chunkStore(),
      sourceId: meta.sourceId,
      send: liveChunkSender(eventId, meta.sourceId),
      onChange: (c) => setUnsent(c.total),
      onHalt: (error, chunk) => {
        halt.error = error;
        halt.chunk = { kind: chunk.kind, seq: chunk.seq };
      },
    });
    const s: LiveSession = { meta, queue, halt, startedAt: Date.now(), abandoned: false };
    session.current = s;
    return s;
  };

  const settle = (out: FinishOutcome) => {
    if (out.kind === 'stopped') {
      setPhase(out.phase);
      return;
    }
    session.current = null;
    setPhase({ kind: 'processing' });
    finishedRef.current(out.source);
  };

  const finish = async (s: LiveSession, acceptGaps: boolean) => {
    setPhase({ kind: 'sending' });
    settle(await finishSession(eventId, s, acceptGaps));
  };

  const onEvent = (s: LiveSession, ev: RecorderEvent) => {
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
          setPhase({
            kind: 'orphan',
            sourceId: source.id,
            durationSeconds: sentDurationSeconds(source),
          });
          return;
        }
        setPhase({ kind: 'resume', leftovers: (await chunkStore().list(source.id)).length });
        return;
      }
      const s = openSession({ sourceId: source.id, pieces: 0, parts: 0, durationMs: 0 });
      s.stream = stream;
      saveMeta(s);
      setElapsedMs(0);
      screen.resetHidden();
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

  /** Halted queue: gives up the refused chunk (gone from this device) and finishes with gaps. */
  const skipRefused = async () => {
    const s = session.current;
    if (!s) return;
    if (s.halt.chunk) await s.queue.drop(s.halt.chunk);
    // Mutated, not replaced: the queue's onHalt writes into this same object.
    s.halt.error = null;
    s.halt.chunk = undefined;
    await finish(s, true);
  };

  /** Finishes a session of another tab or device with what reached the server. */
  const finishOrphan = async () => {
    if (phase.kind !== 'orphan') return;
    setPhase({ kind: 'sending' });
    settle(await finishWithSent(eventId, phase.sourceId, phase.durationSeconds));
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

  // The clock while recording.
  useEffect(() => {
    if (!recording) return;
    const tick = setInterval(() => {
      const s = session.current;
      if (s) setElapsedMs(Date.now() - s.startedAt);
    }, MS_PER_SECOND);
    return () => clearInterval(tick);
  }, [recording]);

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
    wakeLockOk: screen.wakeLockOk,
    wasHidden: screen.wasHidden,
    maxReached,
    discarding,
    start,
    stop,
    sendRest,
    skipRefused,
    finishOrphan,
    discard,
    reset: () => setPhase({ kind: 'consent' }),
  };
}
