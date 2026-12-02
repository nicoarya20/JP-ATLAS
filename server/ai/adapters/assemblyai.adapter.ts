/**
 * AssemblyAI speaker-separation adapter (`assemblyai_transcription`): upload the bytes to
 * `{base}/v2/upload`, create a transcript with `speaker_labels`, then poll `{base}/v2/transcript/{id}`
 * until it is completed or failed, within a bounded total wait. The key goes in the raw
 * `authorization` header (AssemblyAI does not use `Bearer`). Failures carry the reason and the HTTP
 * status only; neither the key nor the transcript is ever logged or put in an error.
 */

import { logger } from '../../logger';
import { MAX_AUDIO_TIMEOUT_MS } from '../ai.config';
import { assemblyAiTranscriptUrl } from '../ai.endpoint';
import { AiUnavailableError, type CallConfig } from '../ai.types';
import { HTTP_OK_MAX, readJson, throwIfNotOk } from './http';

/** Pause between two status polls. */
export const DIARIZE_POLL_INTERVAL_MS = 3_000;
/** Longest total wait for one transcript (upload, create and every poll together). */
export const DIARIZE_MAX_WAIT_MS = 8 * 60_000;
/** Longest wait for the clean-up DELETE of a transcript. */
const DELETE_TIMEOUT_MS = 10_000;
/** Longest provider error text kept on `AssemblyAiTranscriptError` (it is shown to the super-admin). */
const PROVIDER_ERROR_MAX_CHARS = 200;
const UPLOAD_PATH = '/v2/upload';

/** The recording to separate by speaker. */
export type DiarizeInput = {
  audio: Blob;
  /** ISO 639-1 code, e.g. `id`; omitted lets AssemblyAI detect the language. */
  language?: string;
};

/** Poll timing overrides (tests); defaults are the named constants above. */
export type DiarizeOptions = { pollIntervalMs?: number; maxWaitMs?: number };

/** One stretch of speech: `speaker` is 1-based, numbered in order of first appearance. */
export type SpeakerUtterance = { speaker: number; startMs: number; endMs: number; text: string };

/** The utterances, how many speakers were heard, the audio length and the detected language. */
export type DiarizeResult = {
  utterances: SpeakerUtterance[];
  speakerCount: number;
  durationSeconds: number | null;
  language: string | null;
};

/** AssemblyAI finished the transcript with `status: error` (e.g. the file holds no audio). */
export class AssemblyAiTranscriptError extends AiUnavailableError {
  constructor(readonly providerError: string) {
    super('bad_response');
    this.name = 'AssemblyAiTranscriptError';
  }
}

type RawUtterance = { speaker?: unknown; start?: unknown; end?: unknown; text?: unknown };
type TranscriptResponse = {
  id?: unknown;
  status?: unknown;
  error?: unknown;
  utterances?: RawUtterance[] | null;
  audio_duration?: unknown;
  language_code?: unknown;
};

function isTimeout(e: unknown): boolean {
  return e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
}

/** One request without following redirects; transport errors become timeout/network. */
async function send(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new AiUnavailableError(isTimeout(e) ? 'timeout' : 'network');
  }
}

const authHeaders = (cfg: CallConfig): Record<string, string> =>
  cfg.apiKey ? { authorization: cfg.apiKey } : {};

const finiteMs = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;

/** Maps AssemblyAI's speaker letters ("A", "B", ...) to 1, 2, ... in order of first appearance. */
export function mapUtterances(raw: RawUtterance[]): {
  utterances: SpeakerUtterance[];
  speakerCount: number;
} {
  const index = new Map<string, number>();
  const utterances: SpeakerUtterance[] = [];
  for (const u of raw) {
    if (typeof u.text !== 'string' || !u.text.trim()) continue;
    const label = String(u.speaker ?? '?');
    if (!index.has(label)) index.set(label, index.size + 1);
    utterances.push({
      speaker: index.get(label) ?? 0,
      startMs: finiteMs(u.start),
      endMs: finiteMs(u.end),
      text: u.text.trim(),
    });
  }
  return { utterances, speakerCount: index.size };
}

function toResult(data: TranscriptResponse): DiarizeResult {
  const { utterances, speakerCount } = mapUtterances(
    Array.isArray(data.utterances) ? data.utterances : [],
  );
  const seconds = data.audio_duration;
  return {
    utterances,
    speakerCount,
    durationSeconds:
      typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0
        ? Math.round(seconds)
        : null,
    language: typeof data.language_code === 'string' ? data.language_code : null,
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Uploads `input.audio`, asks for a speaker-labelled transcript and waits for it; throws
 * `AiUnavailableError` (auth, rate_limited, timeout, ...) or `AssemblyAiTranscriptError`.
 */
export async function diarizeAssemblyAi(
  cfg: CallConfig,
  input: DiarizeInput,
  opts: DiarizeOptions = {},
): Promise<DiarizeResult> {
  const deadline = Date.now() + (opts.maxWaitMs ?? DIARIZE_MAX_WAIT_MS);
  const interval = opts.pollIntervalMs ?? DIARIZE_POLL_INTERVAL_MS;
  const perCall = () => {
    const left = deadline - Date.now();
    if (left <= 0) throw new AiUnavailableError('timeout');
    return Math.min(cfg.timeoutMs, MAX_AUDIO_TIMEOUT_MS, left);
  };
  const base = cfg.baseUrl.trim().replace(/\/+$/, '');
  const headers = authHeaders(cfg);

  const up = await send(
    `${base}${UPLOAD_PATH}`,
    {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/octet-stream' },
      body: input.audio,
    },
    perCall(),
  );
  await throwIfNotOk(up);
  const uploaded = await readJson<{ upload_url?: unknown }>(up);
  if (typeof uploaded?.upload_url !== 'string') throw new AiUnavailableError('bad_response');

  const transcriptUrl = assemblyAiTranscriptUrl(base);
  const created = await send(
    transcriptUrl,
    {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({
        audio_url: uploaded.upload_url,
        speech_models: [cfg.model],
        speaker_labels: true,
        ...(input.language ? { language_code: input.language } : { language_detection: true }),
      }),
    },
    perCall(),
  );
  await throwIfNotOk(created);
  const job = await readJson<TranscriptResponse>(created);
  if (typeof job?.id !== 'string' || !job.id) throw new AiUnavailableError('bad_response');

  const jobUrl = `${transcriptUrl}/${encodeURIComponent(job.id)}`;
  try {
    return await pollUntilDone(jobUrl, headers, interval, deadline, perCall);
  } finally {
    // Our data should not outlive the answer: this also removes the uploaded file at AssemblyAI.
    await deleteTranscript(jobUrl, headers);
  }
}

/** Polls `jobUrl` until the transcript is completed (result) or failed (throws), within `deadline`. */
async function pollUntilDone(
  jobUrl: string,
  headers: Record<string, string>,
  interval: number,
  deadline: number,
  perCall: () => number,
): Promise<DiarizeResult> {
  for (;;) {
    const res = await send(jobUrl, { method: 'GET', headers }, perCall());
    await throwIfNotOk(res);
    const data = await readJson<TranscriptResponse>(res);
    if (data?.status === 'completed') return toResult(data);
    if (data?.status === 'error') {
      const reason = typeof data.error === 'string' ? data.error : 'unknown error';
      throw new AssemblyAiTranscriptError(reason.slice(0, PROVIDER_ERROR_MAX_CHARS));
    }
    if (data?.status !== 'queued' && data?.status !== 'processing') {
      throw new AiUnavailableError('bad_response');
    }
    if (deadline - Date.now() <= interval) throw new AiUnavailableError('timeout');
    await sleep(interval);
  }
}

/** Best-effort `DELETE` of a transcript (and its uploaded file); a failure is logged with its status only. */
async function deleteTranscript(jobUrl: string, headers: Record<string, string>): Promise<void> {
  try {
    const res = await send(jobUrl, { method: 'DELETE', headers }, DELETE_TIMEOUT_MS);
    if (res.status > HTTP_OK_MAX) {
      logger.warn({ httpStatus: res.status }, 'assemblyai transcript could not be deleted');
    }
  } catch (err) {
    logger.warn(
      { reason: err instanceof AiUnavailableError ? err.reason : 'unknown' },
      'assemblyai transcript could not be deleted',
    );
  }
}

/** Connection test without audio: lists one transcript, which proves the address and the key. */
export async function pingAssemblyAi(cfg: CallConfig, timeoutMs: number): Promise<void> {
  const url = `${assemblyAiTranscriptUrl(cfg.baseUrl)}?limit=1`;
  const res = await send(url, { method: 'GET', headers: authHeaders(cfg) }, timeoutMs);
  await throwIfNotOk(res);
}
