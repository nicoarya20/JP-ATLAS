/** Records one microphone stream twice: standalone pieces cut at silence, plus one continuous stream of parts. */
import { computeRms, createSilenceCutter, needsPreroll } from './silence-cutter';

/** The continuous recorder hands over a part this often. */
export const PART_TIMESLICE_MS = 5_000;
/** The recording stops itself after this long (3 hours). */
export const MAX_RECORDING_MS = 3 * 60 * 60 * 1_000;
/** How often the microphone level is sampled. */
export const LEVEL_POLL_MS = 100;
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

export type RecorderEvent =
  | { kind: 'piece'; seq: number; startMs: number; blob: Blob }
  | { kind: 'part'; seq: number; blob: Blob }
  | { kind: 'level'; rms: number }
  | {
      kind: 'stopped';
      reason: 'user' | 'max-duration';
      durationMs: number;
      pieces: number;
      parts: number;
    }
  | { kind: 'error'; error: unknown };

export type RecorderDeps = {
  MediaRecorder: typeof MediaRecorder;
  createAnalyser: (stream: MediaStream) => { read(frame: Float32Array): void; close(): void };
  now: () => number;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
};

/** First container this browser can record (webm/opus, then mp4 for Safari), or null. */
export function pickMimeType(isSupported: (mime: string) => boolean): string | null {
  return MIME_CANDIDATES.find((m) => isSupported(m)) ?? null;
}

/** Real browser APIs; call only where `MediaRecorder` and `AudioContext` exist. */
export function browserRecorderDeps(): RecorderDeps {
  return {
    MediaRecorder,
    createAnalyser(stream) {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(analyser);
      return {
        read: (f) => analyser.getFloatTimeDomainData(f as Float32Array<ArrayBuffer>),
        close: () => void ctx.close(),
      };
    },
    now: () => performance.now(),
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (h) => window.clearInterval(h as number),
  };
}

type Active = { rec: MediaRecorder; seq: number; startMs: number; done: Promise<void> };

/** Starts recording `stream`; returns `stop()`. Events arrive in order per kind; the last one is `stopped`. */
export function startLiveRecorder(
  stream: MediaStream,
  mime: string,
  onEvent: (event: RecorderEvent) => void,
  deps: RecorderDeps = browserRecorderDeps(),
) {
  const t0 = deps.now();
  const cutter = createSilenceCutter();
  const analyser = deps.createAnalyser(stream);
  const frame = new Float32Array(2048);
  let nextPieceSeq = 0;
  let piecesEmitted = 0;
  const pending: Promise<void>[] = [];
  let partSeq = 0;
  let current: Active;
  let preroll: Active | null = null;
  let finished: Promise<void> | null = null;
  let timer: unknown;

  const elapsed = () => deps.now() - t0;

  function spawnPiece(): Active {
    const seq = nextPieceSeq++;
    const startMs = elapsed();
    const rec = new deps.MediaRecorder(stream, { mimeType: mime });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise<void>((resolve) => {
      rec.onstop = () => {
        if (chunks.length > 0) {
          piecesEmitted = Math.max(piecesEmitted, seq + 1);
          onEvent({ kind: 'piece', seq, startMs, blob: new Blob(chunks, { type: mime }) });
        }
        resolve();
      };
    });
    rec.start();
    return { rec, seq, startMs, done };
  }

  const partRec = new deps.MediaRecorder(stream, { mimeType: mime });
  partRec.ondataavailable = (e) => {
    if (e.data.size > 0) onEvent({ kind: 'part', seq: partSeq++, blob: e.data });
  };
  const partDone = new Promise<void>((resolve) => {
    partRec.onstop = () => resolve();
  });
  partRec.start(PART_TIMESLICE_MS);
  current = spawnPiece();

  function cut() {
    const old = current;
    current = preroll ?? spawnPiece();
    preroll = null;
    cutter.reset();
    pending.push(old.done);
    old.rec.stop();
  }

  function tick() {
    const total = elapsed();
    if (total >= MAX_RECORDING_MS) {
      void stop('max-duration');
      return;
    }
    analyser.read(frame);
    const rms = computeRms(frame);
    onEvent({ kind: 'level', rms });
    const age = total - current.startMs;
    if (!preroll && needsPreroll(age)) preroll = spawnPiece();
    if (cutter.feed(age, rms).cut) cut();
  }

  function stop(reason: 'user' | 'max-duration' = 'user'): Promise<void> {
    finished ??= (async () => {
      deps.clearInterval(timer);
      analyser.close();
      const active = [current, ...(preroll ? [preroll] : [])];
      for (const a of active) if (a.rec.state !== 'inactive') a.rec.stop();
      if (partRec.state !== 'inactive') partRec.stop();
      await Promise.all([...pending, ...active.map((a) => a.done), partDone]);
      onEvent({
        kind: 'stopped',
        reason,
        durationMs: elapsed(),
        pieces: piecesEmitted,
        parts: partSeq,
      });
    })().catch((error) => onEvent({ kind: 'error', error }));
    return finished;
  }

  timer = deps.setInterval(tick, LEVEL_POLL_MS);
  return { stop: () => stop('user') };
}
