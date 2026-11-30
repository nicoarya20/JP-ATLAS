/**
 * Connection test of an AI provider: one tiny forced tool call (plus a 1x1 image for the photo
 * feature), with the failure kind mapped to an Indonesian sentence. Never returns the provider's body.
 */
import { RateLimiter } from '../rate-limit';
import { callTool } from './ai.client';
import type { AiFeature } from './ai.features';
import type { AiFailure, CallConfig, ToolCall } from './ai.types';
import { AiUnavailableError } from './ai.types';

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
};

export type ProviderTestResult = {
  ok: boolean;
  latencyMs: number;
  reason?: string;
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

function pingCall(feature: AiFeature): ToolCall {
  const withImage = feature === 'meeting_photo';
  return {
    system: 'Kamu dipakai untuk uji koneksi. Panggil tool ping dengan ok true.',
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
        properties: { ok: { type: 'boolean' } },
        required: ['ok'],
      },
    },
  };
}

/** Runs the ping against `cfg`; always resolves, failures become `ok: false` with a reason. */
export async function runProviderTest(
  cfg: CallConfig,
  feature: AiFeature,
): Promise<ProviderTestResult> {
  const started = Date.now();
  try {
    await callTool(cfg, pingCall(feature), undefined, {
      timeoutMs: Math.min(cfg.timeoutMs, TEST_TIMEOUT_MS),
      maxTokens: TEST_MAX_TOKENS,
    });
    return { ok: true, latencyMs: Date.now() - started };
  } catch (err) {
    const latencyMs = Date.now() - started;
    if (err instanceof AiUnavailableError) {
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
