/**
 * The live recording of this tab without React: microphone → live session → recorder, every blob
 * buffered in the chunk store and uploaded by the queue; at the end the rest is sent and the session
 * finished. One controller per tab; React reads it through `getSnapshot`/`subscribe`.
 */
import type { LivePhase } from '~/components/events/live-recording.session';
import type { RecordingView } from '~/lib/events-recordings-api';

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
  finishOrphan(): Promise<void>;
  /** Deletes the session and its blobs; `sourceId` for a session of another tab. */
  discard(sourceId?: string): Promise<void>;
  /** Back to the consent step with no target (dialog closed after processing/failure). */
  reset(): void;
  /** Leaves for good (unmount): stops the recorder, keeps the blobs and the meta. */
  abandon(): void;
};

/** Builds the controller of this tab. */
export function createLiveController(_cb: LiveControllerCallbacks): LiveController {
  throw new Error('createLiveController: implemented in the next commit');
}
