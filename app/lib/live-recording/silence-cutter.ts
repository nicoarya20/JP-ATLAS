/** Pure rules that decide when the live recorder cuts one piece and starts the next. */

/** A piece aims at about this long. */
export const TARGET_PIECE_MS = 30_000;
/** No silence cut before the piece is this long. */
export const MIN_CUT_MS = 20_000;
/** Silence cuts are accepted up to here; later only the forced cut remains. */
export const MAX_SOFT_CUT_MS = 45_000;
/** A piece is cut unconditionally at this length. */
export const FORCED_CUT_MS = 60_000;
/** After a forced cut the next piece starts this much earlier, so no word is lost at the seam. */
export const OVERLAP_MS = 1_000;
/** RMS (0..1) below this counts as silence. */
export const SILENCE_RMS_THRESHOLD = 0.01;
/** Silence must last this long to count as a pause between sentences. */
export const MIN_SILENCE_MS = 600;

export type CutDecision = { cut: false } | { cut: true; forced: boolean };

/** Root-mean-square level (0..1) of one frame of float samples. */
export function computeRms(frame: Float32Array): number {
  if (frame.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  return Math.sqrt(sum / frame.length);
}

/** True from this piece age on, when the next piece must already be recording to get the overlap. */
export function needsPreroll(elapsedMs: number): boolean {
  return elapsedMs >= FORCED_CUT_MS - OVERLAP_MS;
}

/** Stateful cut decider for one piece at a time; call `reset()` when a new piece starts. */
export function createSilenceCutter() {
  let silentSince: number | null = null;
  return {
    /** Feeds the piece age and the current level; says whether to cut now. */
    feed(elapsedMs: number, rms: number): CutDecision {
      if (rms < SILENCE_RMS_THRESHOLD) silentSince ??= elapsedMs;
      else silentSince = null;
      if (elapsedMs >= FORCED_CUT_MS) return { cut: true, forced: true };
      const quietFor = silentSince === null ? 0 : elapsedMs - silentSince;
      const inWindow = elapsedMs >= MIN_CUT_MS && elapsedMs <= MAX_SOFT_CUT_MS;
      if (inWindow && quietFor >= MIN_SILENCE_MS) return { cut: true, forced: false };
      return { cut: false };
    },
    /** Forgets the silence seen so far. */
    reset(): void {
      silentSince = null;
    },
  };
}
