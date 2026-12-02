/**
 * Pure helpers for speaker-separated recordings, shared by the server and the browser: no server
 * imports here (the utterance type is a type-only import, erased from the bundle).
 */
import type { SpeakerUtterance } from '../ai/adapters/assemblyai.adapter';

export type { SpeakerUtterance };

/** Code of a separation that failed for an unexpected reason (provider codes are kept as they are). */
export const SPEAKER_ERRORS = { failed: 'SPEAKERS_FAILED' } as const;

/** The label used for a speaker the user has not named, followed by its number ("Pembicara 2"). */
export const SPEAKER_DEFAULT_LABEL = 'Pembicara';

/** Total wait for one speaker separation: this base... */
export const SPEAKERS_WAIT_BASE_MS = 8 * 60_000;
/** ...plus this share of the audio length (AssemblyAI takes a fraction of real time)... */
export const SPEAKERS_WAIT_PER_AUDIO = 0.5;
/** ...up to this cap (a 3-hour live recording). */
export const SPEAKERS_WAIT_MAX_MS = 45 * 60_000;
/** Slack on top of the wait for uploading the file to the provider. */
const SPEAKERS_UPLOAD_SLACK_MS = 4 * 60_000;

/** How long one separation of `durationSeconds` of audio may wait (unknown length: the base). */
export function speakersWaitMs(durationSeconds: number | null): number {
  const audioMs = Math.max(0, durationSeconds ?? 0) * 1000;
  return Math.min(SPEAKERS_WAIT_MAX_MS, SPEAKERS_WAIT_BASE_MS + SPEAKERS_WAIT_PER_AUDIO * audioMs);
}

/** A `pending` separation older than this died with the server process: its wait plus upload slack. */
export const speakersStuckMs = (durationSeconds: number | null): number =>
  speakersWaitMs(durationSeconds) + SPEAKERS_UPLOAD_SLACK_MS;

/** The stuck window of a recording of unknown length (12 min). */
export const NOTE_SPEAKERS_STUCK_MS = speakersStuckMs(null);

/** Longest name a speaker may be given (server refuses longer, the input stops there). */
export const SPEAKER_NAME_MAX = 60;

/** The name shown for speaker `n`: the name the user gave, else `defaultLabel n`. */
export function speakerLabel(
  n: number,
  names: Readonly<Record<string, string>>,
  defaultLabel: string,
): string {
  return names[String(n)]?.trim() || `${defaultLabel} ${n}`;
}

/**
 * The transcript as "Label: text" lines, one per turn: consecutive utterances of the same speaker
 * are merged into one line. Empty utterances are skipped.
 */
export function labelledTranscript(
  utterances: readonly SpeakerUtterance[],
  names: Readonly<Record<string, string>>,
  defaultLabel: string,
): string {
  const turns: Array<{ speaker: number; text: string }> = [];
  for (const u of utterances) {
    const text = u.text.trim();
    if (!text) continue;
    const last = turns.at(-1);
    if (last && last.speaker === u.speaker) last.text = `${last.text} ${text}`;
    else turns.push({ speaker: u.speaker, text });
  }
  return turns.map((t) => `${speakerLabel(t.speaker, names, defaultLabel)}: ${t.text}`).join('\n');
}
