/** Clock that counts only the time spent recording: pausing freezes it, resuming continues from there. */
export type ActiveClock = {
  /** Milliseconds recorded so far, paused time excluded. */
  elapsed(): number;
  pause(): void;
  resume(): void;
  readonly paused: boolean;
};

/** Starts counting now; `now` is any monotonic millisecond source. */
export function createActiveClock(now: () => number): ActiveClock {
  const t0 = now();
  let pausedAt: number | null = null;
  let pausedTotal = 0;
  return {
    elapsed: () => (pausedAt ?? now()) - t0 - pausedTotal,
    pause() {
      pausedAt ??= now();
    },
    resume() {
      if (pausedAt === null) return;
      pausedTotal += now() - pausedAt;
      pausedAt = null;
    },
    get paused() {
      return pausedAt !== null;
    },
  };
}
