/** Pure rules of the recording flow: size pre-check, polling decision, messages, the inserted block, live session meta. */
import { EVENT_NOTE_BODY_MAX } from '@server/event/events.dto';
import { LIVE_MAX_DURATION_MS } from '@server/event/note-live.dto';
import { NOTE_AUDIO_MAX_BYTES } from '@server/event/note-recordings.storage';
import { labelledTranscript, type SpeakerUtterance } from '@server/event/note-speakers.format';
import { DEFAULT_LOCALE, type Locale, NAMESPACES } from '~/i18n';
import { formatEventTime } from '~/lib/events-format';
import type { RecordingSpeakerDetail, RecordingView } from '~/lib/events-recordings-api';
import { appendBlock } from './event-notes.state';

const copy = (locale: Locale) => NAMESPACES.eventOutcomes[locale].recordings;

export const POLL_INTERVAL_MS = 3000;
const BYTES_PER_MB = 1024 * 1024;
const SECONDS_PER_MINUTE = 60;
/**
 * An open live row with no chunk for this long is called interrupted: a running session sends a
 * part every few seconds, and a browser that was offline for a while sends its backlog on return.
 */
export const LIVE_IDLE_MS = 5 * 60_000;

/** The message for a file over the size limit, or null; nothing is uploaded when it is set. */
export function checkRecordingSize(bytes: number, locale: Locale = DEFAULT_LOCALE): string | null {
  if (bytes <= NOTE_AUDIO_MAX_BYTES) return null;
  const mb = (bytes / BYTES_PER_MB).toFixed(1);
  return copy(locale).tooLarge(locale === 'id' ? mb.replace('.', ',') : mb);
}

export type PollDecision = 'wait' | 'done' | 'failed' | 'stale';

type PollState = Pick<RecordingView, 'status' | 'stale'> & {
  speakers?: Pick<NonNullable<RecordingView['speakers']>, 'status' | 'stale'> | null;
};

/** True while the speakers of a transcribed recording are still being told apart (and the job is alive). */
export const isSeparating = (source: PollState): boolean =>
  source.status === 'done' && source.speakers?.status === 'pending' && !source.speakers.stale;

/**
 * What the poller does with the latest state of a recording. A transcribed recording whose speakers
 * are still being separated waits, so its text is inserted once, after the speakers settle.
 */
export function pollDecision(source: PollState): PollDecision {
  if (isSeparating(source)) return 'wait';
  if (source.status === 'done') return 'done';
  if (source.status === 'failed') return 'failed';
  return source.stale ? 'stale' : 'wait';
}

/** True when the list must keep polling: some recording is genuinely running or separating speakers. */
export const listNeedsPolling = (items: readonly PollState[]): boolean =>
  items.some((r) => (r.status === 'pending' && !r.stale) || isSeparating(r));

/**
 * The text of a finished recording: "Label: text" lines when its speakers were separated and loaded
 * (`GET /:sid/speakers`; labels in the reader's language via `defaultLabel`), else the plain transcript.
 */
export function recordingText(
  transcript: string | null,
  speakers: Pick<RecordingSpeakerDetail, 'utterances' | 'names'> | null,
  defaultLabel: string,
): string {
  if (speakers && speakers.utterances.length > 0) {
    const labelled = labelledTranscript(speakers.utterances, speakers.names, defaultLabel);
    if (labelled) return labelled;
  }
  return transcript ?? '';
}

/** First non-empty utterance of each speaker, in speaker order: the sample line of the rename dialog. */
export function speakerSamples(utterances: readonly SpeakerUtterance[]): SpeakerUtterance[] {
  const first = new Map<number, SpeakerUtterance>();
  for (const u of utterances) if (u.text.trim() && !first.has(u.speaker)) first.set(u.speaker, u);
  return [...first.values()].sort((a, b) => a.speaker - b.speaker);
}

export type LiveBadge = 'recording' | 'interrupted' | null;

/**
 * Badge of a live row still `recording`: interrupted once no chunk arrived for `LIVE_IDLE_MS`.
 * `nowMs` is server time, like `lastChunkAt`, so a wrong device clock does not matter.
 */
export function liveBadge(
  source: Pick<RecordingView, 'status' | 'live'>,
  nowMs: number,
): LiveBadge {
  if (source.status !== 'recording') return null;
  const last = source.live ? Date.parse(source.live.lastChunkAt) : Number.NaN;
  return nowMs - last > LIVE_IDLE_MS ? 'interrupted' : 'recording';
}

/**
 * Length of an open live session this browser did not record (another tab or device): from its
 * start to its last chunk, at most the 3-hour cap. Pure.
 */
export function sentDurationSeconds(source: Pick<RecordingView, 'createdAt' | 'live'>): number {
  const start = Date.parse(source.createdAt);
  const last = source.live ? Date.parse(source.live.lastChunkAt) : start;
  const ms = Number.isFinite(last - start) ? Math.max(0, last - start) : 0;
  return Math.round(Math.min(ms, LIVE_MAX_DURATION_MS) / 1000);
}

/** What this browser remembers of its own unfinished live session, so a reload can finish it. */
export type LiveSessionMeta = {
  sourceId: string;
  pieces: number;
  parts: number;
  durationMs: number;
};

/** Browser storage key of the unfinished live session of an event. */
export const liveSessionKey = (eventId: string) => `live-recording:${eventId}`;

/** Parses stored session meta; null for anything missing or malformed. */
export function parseLiveSession(raw: string | null): LiveSessionMeta | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LiveSessionMeta>;
    const count = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0;
    if (typeof v.sourceId !== 'string' || !v.sourceId) return null;
    if (!count(v.pieces) || !count(v.parts) || typeof v.durationMs !== 'number') return null;
    return {
      sourceId: v.sourceId,
      pieces: v.pieces as number,
      parts: v.parts as number,
      durationMs: Math.max(0, v.durationMs),
    };
  } catch {
    // Written by an older build or edited by hand: treat as no session rather than failing the dialog.
    return null;
  }
}

/** Actionable sentence for a failed recording; `RAW_DELETED` (410) is told apart from the rest. */
export function recordingErrorMessage(
  code: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const C = copy(locale);
  if (!code) return C.unknownError;
  if (code === 'RAW_DELETED') return C.rawGone;
  return C.errors[code] ?? C.unknownError;
}

/** `mm:ss` of a duration; a dash when the server has not measured it. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '–';
  const m = Math.floor(seconds / SECONDS_PER_MINUTE);
  const s = Math.floor(seconds % SECONDS_PER_MINUTE);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** The block inserted into the editor: "— Dari rekaman, 10.05 —" and the transcript. */
export const recordingBlock = (
  createdAt: string,
  timeZone: string,
  text: string,
  locale: Locale = DEFAULT_LOCALE,
) => copy(locale).block(formatEventTime(createdAt, timeZone, locale), text.trim());

/** True when `block` still fits under `text` within the minutes limit. */
export const blockFits = (text: string, block: string): boolean =>
  appendBlock(text, block).length <= EVENT_NOTE_BODY_MAX;
