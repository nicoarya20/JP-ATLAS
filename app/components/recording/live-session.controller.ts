/**
 * The live recording of this tab without React: microphone → live session → recorder, every blob
 * buffered in the chunk store and uploaded by the queue; at the end the rest is sent and the session
 * finished. One controller per tab; React reads it through `getSnapshot`/`subscribe`.
 */
import {
  type LiveSessionMeta,
  sentDurationSeconds,
} from '~/components/events/event-recordings.logic';
import {
  chunkStore,
  type FinishOutcome,
  finishSession,
  finishWithSent,
  type LivePhase,
  type LiveSession,
  openMicrophone,
  purgeChunks,
  readMeta,
  stopTracks,
  writeMeta,
} from '~/components/events/live-recording.session';
import { getActiveLocale, NAMESPACES } from '~/i18n';
import { deleteNoteRecording, type RecordingView } from '~/lib/events-recordings-api';
import { liveChunkSender, startLiveRecording } from '~/lib/events-recordings-live-api';
import { ApiError, describeApiError } from '~/lib/http';
import { type RecorderEvent, startLiveRecorder } from '~/lib/live-recording/recorder';
import { createUploadQueue } from '~/lib/live-recording/upload-queue';

const HTTP_NOT_FOUND = 404;
const INITIAL: RecordSnapshot = {
  target: null,
  phase: { kind: 'consent' },
  unsent: 0,
  maxReached: false,
  discarding: false,
  haltedLive: false,
};

export type RecordTarget = { eventId: string; title: string };

export type RecordSnapshot = {
  target: RecordTarget | null;
  phase: LivePhase;
  unsent: number;
  maxReached: boolean;
  discarding: boolean;
  /** The upload queue halted while still recording: the dock/dialog offers skip or retry. */
  haltedLive: boolean;
};

export type LiveControllerCallbacks = {
  /** Transcription started: the row of the finished session. */
  onFinished(target: RecordTarget, source: RecordingView, maxReached: boolean): void;
  onDiscarded(target: RecordTarget): void;
  onDiscardFailed(target: RecordTarget, error: unknown): void;
};

export type LiveController = {
  getSnapshot(): RecordSnapshot;
  subscribe(listener: () => void): () => void;
  /** Recorded time in ms (paused time excluded). */
  elapsedMs(): number;
  /** Offers the remembered unfinished session of the event, if any (phase `resume`). */
  checkRemembered(target: RecordTarget): void;
  start(target: RecordTarget): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
  /** Stops when recording, else sends the rest; true when the session finished cleanly. */
  finishNow(): Promise<boolean>;
  sendRest(acceptGaps?: boolean): void;
  skipRefused(): Promise<void>;
  /** While recording with a halted queue: tries the refused chunk again; recording carries on. */
  retryUpload(): void;
  finishOrphan(): Promise<void>;
  /** Deletes the session and its blobs; `sourceId` for a session of another tab. */
  discard(sourceId?: string): Promise<void>;
  /** Back to the consent step with no target (dialog closed after processing/failure). */
  reset(): void;
  /** Leaves for good (unmount): stops the recorder, keeps the blobs and the meta. */
  abandon(): void;
};

/** Builds the controller of this tab. */
export function createLiveController(cb: LiveControllerCallbacks): LiveController {
  let snap: RecordSnapshot = INITIAL;
  let session: LiveSession | null = null;
  let lastMs = 0;
  /** Bumped by `abandon`: a `start` still waiting on the microphone or the server gives up. */
  let startToken = 0;
  const listeners = new Set<() => void>();

  const set = (patch: Partial<RecordSnapshot>) => {
    snap = { ...snap, ...patch };
    for (const l of listeners) l();
  };
  const phase = (p: LivePhase) => set({ phase: p });
  const eventIdOf = () => snap.target?.eventId ?? '';

  const openSession = (eventId: string, meta: LiveSessionMeta): LiveSession => {
    const halt: LiveSession['halt'] = { error: null };
    const queue = createUploadQueue({
      store: chunkStore(),
      sourceId: meta.sourceId,
      send: liveChunkSender(eventId, meta.sourceId),
      onChange: (c) => set({ unsent: c.total }),
      onHalt: (error, chunk) => {
        halt.error = error;
        halt.chunk = { kind: chunk.kind, seq: chunk.seq };
        const k = snap.phase.kind;
        if (k === 'recording' || k === 'paused') set({ haltedLive: true });
      },
    });
    session = { meta, queue, halt, startedAt: Date.now(), abandoned: false };
    return session;
  };

  const settle = (out: FinishOutcome) => {
    if (out.kind === 'stopped') {
      phase(out.phase);
      return;
    }
    session = null;
    set({ phase: { kind: 'processing' }, haltedLive: false });
    if (snap.target) cb.onFinished(snap.target, out.source, snap.maxReached);
  };

  const finish = async (s: LiveSession, acceptGaps: boolean) => {
    phase({ kind: 'sending' });
    settle(await finishSession(eventIdOf(), s, acceptGaps || Boolean(s.acceptGaps)));
  };

  const onEvent = (s: LiveSession, ev: RecorderEvent) => {
    const eventId = eventIdOf();
    if (ev.kind === 'piece' || ev.kind === 'part') {
      void s.queue.enqueue({ sourceId: s.meta.sourceId, ...ev });
      const key = ev.kind === 'piece' ? 'pieces' : 'parts';
      s.meta = {
        ...s.meta,
        [key]: Math.max(s.meta[key], ev.seq + 1),
        durationMs: s.recorder?.activeMs() ?? s.meta.durationMs,
      };
      writeMeta(eventId, s.meta);
    } else if (ev.kind === 'stopped') {
      s.meta = { ...s.meta, pieces: ev.pieces, parts: ev.parts, durationMs: ev.durationMs };
      lastMs = ev.durationMs;
      writeMeta(eventId, s.meta);
      stopTracks(s.stream);
      if (s.abandoned) return;
      if (ev.reason === 'max-duration') set({ maxReached: true });
      void finish(s, false);
    } else if (ev.kind === 'error') {
      stopTracks(s.stream);
      set({
        haltedLive: false,
        phase: {
          kind: 'failed',
          message: NAMESPACES.errors[getActiveLocale()].generic,
          resumable: true,
        },
      });
    }
  };

  const busyElsewhere = (target: RecordTarget) =>
    session !== null && snap.target?.eventId !== target.eventId;

  const start = async (target: RecordTarget) => {
    if (busyElsewhere(target)) return;
    const token = ++startToken;
    set({ target, phase: { kind: 'asking' } });
    const mic = await openMicrophone();
    if (token !== startToken) {
      if (typeof mic === 'object') stopTracks(mic.stream);
      return;
    }
    if (mic === 'unsupported' || mic === 'denied') {
      phase({ kind: mic });
      return;
    }
    const { stream, mime } = mic;
    let opened: LiveSession | null = null;
    try {
      const { source, resumed } = await startLiveRecording(target.eventId, { consent: true, mime });
      if (token !== startToken) {
        stopTracks(stream);
        return;
      }
      if (resumed) {
        // An open session this tab cannot continue (its recorder is gone): finish or discard it first.
        stopTracks(stream);
        if (readMeta(target.eventId)?.sourceId !== source.id) {
          phase({
            kind: 'orphan',
            sourceId: source.id,
            durationSeconds: sentDurationSeconds(source),
          });
          return;
        }
        phase({ kind: 'resume', leftovers: (await chunkStore().list(source.id)).length });
        return;
      }
      const meta = { sourceId: source.id, pieces: 0, parts: 0, durationMs: 0 };
      const s = openSession(target.eventId, meta);
      opened = s;
      s.stream = stream;
      writeMeta(target.eventId, meta);
      lastMs = 0;
      set({ maxReached: false, haltedLive: false, unsent: 0, phase: { kind: 'recording' } });
      s.recorder = startLiveRecorder(stream, mime, (ev) => onEvent(s, ev));
    } catch (err) {
      stopTracks(stream);
      if (opened) {
        // The recorder never started: no session to keep here (the server row and meta stay for a resume).
        opened.queue.dispose();
        session = null;
      }
      phase({ kind: 'failed', message: describeApiError(err), resumable: false });
    }
  };

  const sendRest = (acceptGaps = false) => {
    const eventId = eventIdOf();
    const meta = session?.meta ?? readMeta(eventId);
    if (!meta) return;
    void finish(session ?? openSession(eventId, meta), acceptGaps);
  };

  /** Resolves when the session left recording/paused/sending; true when it finished cleanly. */
  const settled = () =>
    new Promise<boolean>((resolve) => {
      const check = () => {
        const k = snap.phase.kind;
        if (k === 'recording' || k === 'paused' || k === 'sending') return;
        listeners.delete(check);
        resolve(k === 'processing');
      };
      listeners.add(check);
      check();
    });

  return {
    getSnapshot: () => snap,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    elapsedMs: () => session?.recorder?.activeMs() ?? lastMs,

    checkRemembered(target) {
      if (session) return;
      set({ target });
      const meta = readMeta(target.eventId);
      if (!meta) {
        const k = snap.phase.kind;
        if (k === 'processing' || k === 'failed') phase({ kind: 'consent' });
        return;
      }
      void chunkStore()
        .list(meta.sourceId)
        .then((left) => {
          if (!session && snap.target?.eventId === target.eventId)
            phase({ kind: 'resume', leftovers: left.length });
        });
    },
    start,
    pause() {
      if (snap.phase.kind !== 'recording' || !session?.recorder) return;
      session.recorder.pause();
      phase({ kind: 'paused' });
    },
    resume() {
      if (snap.phase.kind !== 'paused' || !session?.recorder) return;
      session.recorder.resume();
      phase({ kind: 'recording' });
    },
    /** Stops recording; the `stopped` event sends the rest and finishes. */
    stop() {
      void session?.recorder?.stop();
    },
    finishNow() {
      const k = snap.phase.kind;
      if (k === 'recording' || k === 'paused') void session?.recorder?.stop();
      else if (
        k === 'resume' ||
        k === 'halted' ||
        (snap.phase.kind === 'failed' && snap.phase.resumable)
      )
        sendRest();
      return settled();
    },
    sendRest,
    async skipRefused() {
      const s = session;
      if (!s) return;
      if (s.halt.chunk) await s.queue.drop(s.halt.chunk);
      // Mutated, not replaced: the queue's onHalt writes into this same object.
      s.halt.error = null;
      s.halt.chunk = undefined;
      if (snap.haltedLive) {
        // Still recording: the gap is accepted at the end and the queue carries on.
        s.acceptGaps = true;
        set({ haltedLive: false });
        void s.queue.resume();
        return;
      }
      await finish(s, true);
    },
    retryUpload() {
      const s = session;
      if (!s || !snap.haltedLive) return;
      s.halt.error = null;
      s.halt.chunk = undefined;
      set({ haltedLive: false });
      // A chunk refused again halts the queue again and brings `haltedLive` back.
      void s.queue.resume();
    },
    async finishOrphan() {
      if (snap.phase.kind !== 'orphan') return;
      const { sourceId, durationSeconds } = snap.phase;
      phase({ kind: 'sending' });
      settle(await finishWithSent(eventIdOf(), sourceId, durationSeconds));
    },
    async discard(sourceId) {
      const s = session;
      const target = snap.target;
      const sid = sourceId ?? s?.meta.sourceId ?? readMeta(eventIdOf())?.sourceId;
      if (!sid || !target) return;
      set({ discarding: true });
      if (s) {
        s.abandoned = true;
        await s.recorder?.stop();
        s.queue.dispose();
      }
      try {
        await deleteNoteRecording(target.eventId, sid);
      } catch (err) {
        if (!(err instanceof ApiError && err.status === HTTP_NOT_FOUND)) {
          set({ discarding: false });
          if (s) phase({ kind: 'resume', leftovers: s.queue.unsent().total });
          cb.onDiscardFailed(target, err);
          return;
        }
      }
      await purgeChunks(sid);
      if (readMeta(target.eventId)?.sourceId === sid) writeMeta(target.eventId, null);
      session = null;
      lastMs = 0;
      set({ discarding: false, unsent: 0, haltedLive: false, phase: { kind: 'consent' } });
      cb.onDiscarded(target);
    },
    reset() {
      if (session) return;
      lastMs = 0;
      set({ ...INITIAL });
    },
    abandon() {
      startToken++;
      const s = session;
      if (!s) return;
      s.abandoned = true;
      void s.recorder?.stop();
      s.queue.dispose();
      stopTracks(s.stream);
    },
  };
}
