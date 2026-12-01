/** Fetch with timeout and status classification shared by the adapters; never echoes a body. */
import { type AiFailure, AiUnavailableError, type CallOptions } from '../ai.types';

export const HTTP_OK_MAX = 299;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_REQUEST = 400;
const HTTP_RATE_LIMITED = 429;
const HTTP_TOO_LARGE = 413;
const HTTP_SERVER_ERROR_MIN = 500;
// Same ceilings as `ai.config.ts` (MAX_TIMEOUT_MS, MAX_MAX_TOKENS): a per-call override may raise
// the default but never past what the environment itself may ask for.
const CALL_TIMEOUT_CEILING_MS = 60_000;
const CALL_MAX_TOKENS_CEILING = 8_000;
const UNSUPPORTED_HINT = /tool_choice|tools?\b|image|vision/i;

/** A positive whole override capped at `ceiling`, else the configured value. */
function pick(override: number | undefined, configured: number, ceiling: number): number {
  return override !== undefined && Number.isInteger(override) && override > 0
    ? Math.min(override, ceiling)
    : configured;
}

/** The timeout and token ceiling one call runs with. */
export function limitsOf(
  cfg: { timeoutMs: number; maxTokens: number },
  opts: CallOptions,
): { timeoutMs: number; maxTokens: number } {
  return {
    timeoutMs: pick(opts.timeoutMs, cfg.timeoutMs, CALL_TIMEOUT_CEILING_MS),
    maxTokens: pick(opts.maxTokens, cfg.maxTokens, CALL_MAX_TOKENS_CEILING),
  };
}

function isTimeout(e: unknown): boolean {
  return e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
}

/** POSTs JSON without following redirects; transport errors become timeout/network. */
export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new AiUnavailableError(isTimeout(e) ? 'timeout' : 'network');
  }
}

/** POSTs multipart form data without following redirects; the content type (with boundary) is set by fetch. */
export async function postForm(
  url: string,
  headers: Record<string, string>,
  form: FormData,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers,
      body: form,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new AiUnavailableError(isTimeout(e) ? 'timeout' : 'network');
  }
}

/** Throws the failure for a non-2xx answer; reads the body only to spot an unsupported feature. */
export async function throwIfNotOk(res: Response): Promise<void> {
  if (res.status <= HTTP_OK_MAX) return;
  let reason: AiFailure;
  if (res.status === HTTP_RATE_LIMITED) reason = 'rate_limited';
  else if (res.status === HTTP_UNAUTHORIZED || res.status === HTTP_FORBIDDEN) reason = 'auth';
  else if (res.status === HTTP_NOT_FOUND) reason = 'not_found';
  else if (res.status === HTTP_TOO_LARGE) reason = 'too_large';
  else if (res.status >= HTTP_SERVER_ERROR_MIN) reason = 'http_server';
  else reason = 'http_client';
  if (res.status === HTTP_BAD_REQUEST) {
    const text = await res.text().catch(() => '');
    if (UNSUPPORTED_HINT.test(text)) reason = 'unsupported';
  }
  throw new AiUnavailableError(reason, res.status);
}

/** Parses the JSON body; a cut-off read counts as timeout, anything else as bad_response. */
export async function readJson<T>(res: Response): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch (e) {
    throw new AiUnavailableError(isTimeout(e) ? 'timeout' : 'bad_response');
  }
}
