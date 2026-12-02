/** Pure rules of the recording flow: size pre-check, polling decision, messages, the inserted block. */
import { EVENT_NOTE_BODY_MAX } from '@server/event/events.dto';
import { NOTE_AUDIO_MAX_BYTES } from '@server/event/note-recordings.storage';
import { DEFAULT_LOCALE, type Locale, NAMESPACES } from '~/i18n';
import { formatEventTime } from '~/lib/events-format';
import type { RecordingView } from '~/lib/events-recordings-api';
import { appendBlock } from './event-notes.state';

const copy = (locale: Locale) => NAMESPACES.eventOutcomes[locale].recordings;

export const POLL_INTERVAL_MS = 3000;
const BYTES_PER_MB = 1024 * 1024;
const SECONDS_PER_MINUTE = 60;

/** The message for a file over the size limit, or null; nothing is uploaded when it is set. */
export function checkRecordingSize(bytes: number, locale: Locale = DEFAULT_LOCALE): string | null {
  if (bytes <= NOTE_AUDIO_MAX_BYTES) return null;
  const mb = (bytes / BYTES_PER_MB).toFixed(1);
  return copy(locale).tooLarge(locale === 'id' ? mb.replace('.', ',') : mb);
}

export type PollDecision = 'wait' | 'done' | 'failed' | 'stale';

/** What the poller does with the latest state of a recording. */
export function pollDecision(source: Pick<RecordingView, 'status' | 'stale'>): PollDecision {
  if (source.status === 'done') return 'done';
  if (source.status === 'failed') return 'failed';
  return source.stale ? 'stale' : 'wait';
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
