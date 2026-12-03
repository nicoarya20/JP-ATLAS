/**
 * Connection test of an AI provider: one tiny forced tool call (plus a 1x1 image for the photo
 * feature), with the failure kind mapped to an Indonesian sentence. Never returns the provider's body.
 */
import { RateLimiter } from '../rate-limit';
import { pingAssemblyAi } from './adapters/assemblyai.adapter';
import { transcribeOpenAi } from './adapters/openai-transcription.adapter';
import { silentWav } from './ai.audio.silence';
import { callTool } from './ai.client';
import type { AiFeature } from './ai.features';
import type { AiFailure, AiUsage, CallConfig, ToolCall } from './ai.types';
import { AiUnavailableError } from './ai.types';
import { recordUsage } from './ai.usage.record';

const TEST_TIMEOUT_MS = 20_000;
const TEST_MAX_TOKENS = 64;
const WINDOW_MS = 60_000;
const USER_LIMIT = 5;
const GLOBAL_LIMIT = 20;
const GLOBAL_KEY = 'global';

/** A 1x1 transparent PNG: enough to prove the model accepts an image input. */
const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export const AI_TEST_FAILURE_TEXT: Record<AiFailure, string> = {
  timeout: 'Provider tidak menjawab tepat waktu',
  network: 'Provider tidak bisa dihubungi. Periksa alamat dan jaringan',
  rate_limited: 'Provider membatasi permintaan (rate limit)',
  auth: 'Key ditolak provider',
  not_found: 'Alamat atau model tidak ditemukan di provider',
  unsupported: 'Model tidak mendukung tool call atau gambar',
  http_client: 'Provider menolak permintaan uji',
  http_server: 'Provider sedang bermasalah',
  bad_response: 'Jawaban provider tidak bisa dipahami',
  truncated: 'Jawaban provider terpotong sebelum selesai',
  too_large: 'Berkas terlalu besar untuk provider',
  breaker_open: 'Semua penyedia AI sedang dijeda sementara, coba lagi sebentar lagi.',
};

/** Why a test that reached the provider still failed: the canary word of the system prompt never came back. */
export type ProviderTestCode = 'system_ignored' | 'instructions_ignored';

export const SYSTEM_IGNORED_TEXT = 'Provider mengabaikan system prompt. Aktifkan mode kompatibel.';
export const INSTRUCTIONS_IGNORED_TEXT =
  'Provider tidak mengikuti instruksi walau mode kompatibel aktif. Coba model lain.';

export type ProviderTestResult = {
  ok: boolean;
  latencyMs: number;
  reason?: string;
  code?: ProviderTestCode;
  httpStatus?: number;
};

const userLimiter = new RateLimiter({ windowMs: WINDOW_MS, limit: USER_LIMIT, enabled: true });
const globalLimiter = new RateLimiter({ windowMs: WINDOW_MS, limit: GLOBAL_LIMIT, enabled: true });

/** Counts one test for the user and globally; the first limit hit decides the wait in ms. */
export function checkTestRate(userId: string): { limited: boolean; retryAfterMs: number } {
  const mine = userLimiter.check(userId);
  if (mine.limited) return { limited: true, retryAfterMs: mine.retryAfterMs };
  const all = globalLimiter.check(GLOBAL_KEY);
  return { limited: all.limited, retryAfterMs: all.retryAfterMs };
}

/** Clears both limiters (tests). */
export function resetTestRate(): void {
  userLimiter.reset();
  globalLimiter.reset();
}

/** A fresh canary word per test; it appears only in the system prompt, so the model can echo it only if it saw it. */
function newNonce(): string {
  return `PING-${crypto.randomUUID().slice(0, 8)}`;
}

function pingCall(feature: AiFeature, nonce: string): ToolCall {
  const withImage = feature === 'meeting_photo';
  return {
    system: `Kamu dipakai untuk uji koneksi. Panggil tool ping dengan ok true dan isi word dengan persis ${nonce}.`,
    user: withImage
      ? [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: TINY_PNG } },
          { type: 'text', text: 'Uji koneksi. Panggil tool ping.' },
        ]
      : 'Uji koneksi. Panggil tool ping.',
    tool: {
      name: 'ping',
      description: 'Balas uji koneksi.',
      input_schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' }, word: { type: 'string' } },
        required: ['ok', 'word'],
      },
    },
  };
}

/** True when the ping tool input carries the canary word. */
function echoesNonce(answer: unknown, nonce: string): boolean {
  const word = (answer as { word?: unknown } | null)?.word;
  return typeof word === 'string' && word.toLowerCase().includes(nonce.toLowerCase());
}

/** Writes the ledger row of one test ping (source 'test'; attempt 1, no failover). */
function recordPing(
  cfg: CallConfig,
  feature: AiFeature,
  userId: string | null,
  startedAt: number,
  usage: AiUsage | null,
  failure: AiUnavailableError | null,
): void {
  recordUsage({
    feature,
    slotId: cfg.slotId ?? null,
    slotRole: cfg.source === 'env' ? 'env' : 'primary',
    adapter: cfg.adapter ?? 'anthropic_messages',
    model: cfg.model,
    source: 'test',
    userId,
    turnId: null,
    attempt: 1,
    status: failure ? 'error' : 'ok',
    failureKind: failure?.reason ?? null,
    httpStatus: failure?.httpStatus ?? null,
    latencyMs: Date.now() - startedAt,
    usage,
  });
}

/**
 * Runs the ping against `cfg`; always resolves, failures become `ok: false` with a reason.
 * Calls the adapter directly (no quota, no failover) and records a `source: 'test'` ledger row.
 */
export async function runProviderTest(
  cfg: CallConfig,
  feature: AiFeature,
  userId: string | null = null,
): Promise<ProviderTestResult> {
  const started = Date.now();
  let usage: AiUsage | null = null;
  try {
    if (cfg.adapter === 'openai_transcription') {
      // 2xx with a string `text` is a pass; silence usually transcribes to an empty string.
      await transcribeOpenAi(cfg, {
        audio: new Blob([silentWav()], { type: 'audio/wav' }),
        filename: 'ping.wav',
        timeoutMs: Math.min(cfg.timeoutMs, TEST_TIMEOUT_MS),
      });
    } else if (cfg.adapter === 'assemblyai_transcription') {
      // Lists one transcript: proves address and key without uploading audio or being billed.
      await pingAssemblyAi(cfg, Math.min(cfg.timeoutMs, TEST_TIMEOUT_MS));
    } else {
      const nonce = newNonce();
      const answer = await callTool(
        cfg,
        pingCall(feature, nonce),
        (u) => {
          usage = u;
        },
        { timeoutMs: Math.min(cfg.timeoutMs, TEST_TIMEOUT_MS), maxTokens: TEST_MAX_TOKENS },
      );
      if (!echoesNonce(answer, nonce)) {
        // The call itself worked but its answer is unusable, so the ledger row is an error, not an ok.
        recordPing(cfg, feature, userId, started, usage, new AiUnavailableError('bad_response'));
        return cfg.systemInUser
          ? {
              ok: false,
              latencyMs: Date.now() - started,
              reason: INSTRUCTIONS_IGNORED_TEXT,
              code: 'instructions_ignored',
            }
          : {
              ok: false,
              latencyMs: Date.now() - started,
              reason: SYSTEM_IGNORED_TEXT,
              code: 'system_ignored',
            };
      }
    }
    recordPing(cfg, feature, userId, started, usage, null);
    return { ok: true, latencyMs: Date.now() - started };
  } catch (err) {
    const latencyMs = Date.now() - started;
    if (err instanceof AiUnavailableError) {
      recordPing(cfg, feature, userId, started, usage, err);
      return {
        ok: false,
        latencyMs,
        reason: AI_TEST_FAILURE_TEXT[err.reason],
        ...(err.httpStatus ? { httpStatus: err.httpStatus } : {}),
      };
    }
    return { ok: false, latencyMs, reason: 'Uji koneksi gagal karena kesalahan tak terduga' };
  }
}
