/**
 * OpenAI-compatible speech-to-text adapter (OpenAI `gpt-transcribe`, Groq Whisper, a local
 * whisper-server): one multipart POST to `{base}/audio/transcriptions`. Unlike the chat adapters
 * it takes audio, not a tool call, so it does not implement `AiAdapter`. Failures carry the reason
 * only, never the provider body or the transcript.
 */

import { MAX_AUDIO_TIMEOUT_MS } from '../ai.config';
import { transcriptionsUrl } from '../ai.endpoint';
import { AiUnavailableError, type CallConfig } from '../ai.types';
import { postForm, readJson, throwIfNotOk } from './http';
import { keyHeader } from './openai.adapter';

/** Models that answer `verbose_json` (with `duration`); the newer ones only know plain `json`. */
const VERBOSE_JSON_MODELS = /^whisper/i;

/** What one transcription call sends. */
export type TranscribeInput = {
  audio: Blob;
  filename: string;
  /** ISO 639-1 code, e.g. `id`; omitted lets the model detect it. */
  language?: string;
  /** Names and terms the speakers use; steers the spelling. */
  prompt?: string;
  /** Per-call timeout in ms, capped at 300 s; defaults to the slot's. */
  timeoutMs?: number;
};

/** The text of the recording, its length when the provider reported one, and the raw usage block. */
export type TranscribeResult = {
  text: string;
  durationSeconds: number | null;
  usage: Record<string, unknown> | null;
};

type TranscriptionResponse = {
  text?: unknown;
  duration?: unknown;
  usage?: { seconds?: unknown } & Record<string, unknown>;
};

/** Trims, unifies line breaks and collapses runs of spaces and blank lines (whisper-server pads its text). */
export function normaliseTranscript(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function secondsOf(data: TranscriptionResponse): number | null {
  const v = data.duration ?? data.usage?.seconds;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
}

/** Transcribes `input.audio`; throws `AiUnavailableError` (auth, rate_limited, too_large, timeout, ...). */
export async function transcribeOpenAi(
  cfg: CallConfig,
  input: TranscribeInput,
): Promise<TranscribeResult> {
  const form = new FormData();
  form.append('file', input.audio, input.filename);
  form.append('model', cfg.model);
  if (input.language) form.append('language', input.language);
  if (input.prompt) form.append('prompt', input.prompt);
  form.append('response_format', VERBOSE_JSON_MODELS.test(cfg.model) ? 'verbose_json' : 'json');
  const timeoutMs = Math.min(input.timeoutMs ?? cfg.timeoutMs, MAX_AUDIO_TIMEOUT_MS);
  const res = await postForm(transcriptionsUrl(cfg.baseUrl), keyHeader(cfg), form, timeoutMs);
  await throwIfNotOk(res);
  const data = await readJson<TranscriptionResponse>(res);
  if (!data || typeof data.text !== 'string') throw new AiUnavailableError('bad_response');
  return {
    text: normaliseTranscript(data.text),
    durationSeconds: secondsOf(data),
    usage: data.usage && typeof data.usage === 'object' ? data.usage : null,
  };
}
