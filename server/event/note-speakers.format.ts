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

/**
 * A `pending` speaker separation older than this died with the server process; longer than the adapter's
 * total wait (`DIARIZE_MAX_WAIT_MS`, 8 min) plus the upload of a 25 MB file.
 */
export const NOTE_SPEAKERS_STUCK_MS = 12 * 60_000;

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
