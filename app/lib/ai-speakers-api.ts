/** Client of the speaker-separation recording test (`POST /api/ai-providers/meeting_speakers/sample`) and its text helpers. */
import type { SpeakerTestOutcome } from '@server/ai/ai.speakers-test';
import { NOTE_AUDIO_MAX_BYTES } from '@server/event/note-recordings.storage';
import type { NamespaceMessages } from '~/i18n';
import { ApiError, apiRequest, describeApiError } from './http';

export type { SpeakerTestOutcome };

type Copy = NamespaceMessages<'aiSpeakers'>;

const SAMPLE_URL = '/api/ai-providers/meeting_speakers/sample';
const BYTES_PER_MB = 1024 * 1024;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

/** Largest recording the test accepts, in whole MB (same limit as meeting recordings). */
export const SAMPLE_MAX_MB = NOTE_AUDIO_MAX_BYTES / BYTES_PER_MB;

/** True when `file` is over the recording limit, so the client can refuse it before uploading. */
export const isSampleTooLarge = (file: File) => file.size > NOTE_AUDIO_MAX_BYTES;

/** Uploads `file` and waits for the speaker-labelled transcript; throws `ApiError` on a 4xx/5xx. */
export function runSpeakerSample(file: File): Promise<SpeakerTestOutcome> {
  const form = new FormData();
  form.append('file', file);
  return apiRequest<SpeakerTestOutcome>(SAMPLE_URL, { method: 'POST', body: form });
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `m:ss` (or `h:mm:ss` from one hour) for a position or length given in seconds. */
export function clockText(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / SECONDS_PER_HOUR);
  const m = Math.floor((s % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const sec = s % SECONDS_PER_MINUTE;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** The sentence for a request the server refused (file, slot or rate problems), in `t`'s language. */
export function sampleErrorText(err: unknown, t: Copy): string {
  if (err instanceof ApiError) {
    if (err.code === 'FILE_REQUIRED') return t.errors.fileRequired;
    if (err.code === 'FILE_TOO_LARGE') return t.errors.tooLarge(SAMPLE_MAX_MB);
    if (err.code === 'UNSUPPORTED_MEDIA') return t.errors.badType;
    if (err.code === 'AI_DISABLED') return t.errors.notConfigured;
    if (err.code === 'AI_SAMPLE_TIMEOUT') return t.errors.sampleTimeout;
    if (err.code === 'AI_TEST_RATE_LIMITED' || err.status === 429) return t.errors.rateLimited;
  }
  return describeApiError(err);
}

/** The sentence for a provider failure, with AssemblyAI's own words when it gave any. */
export function outcomeFailureText(
  outcome: Extract<SpeakerTestOutcome, { ok: false }>,
  t: Copy,
): string {
  const base = t.failure[outcome.failure];
  const status = outcome.httpStatus ? ` (HTTP ${outcome.httpStatus})` : '';
  const said = outcome.providerError ? ` ${t.errors.providerSaid(outcome.providerError)}` : '';
  return `${base}${status}${said}`;
}
