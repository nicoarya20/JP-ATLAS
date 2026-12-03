/**
 * Streaming OpenAI-compatible chat. Yields `delta` events, then `usage` (null when the gateway sent
 * none or rejected `stream_options`), then `done`. Failures throw `AiUnavailableError` with the same
 * failure kinds as the non-stream adapter; a body is never echoed.
 */
import { chatUrl } from '../ai.endpoint';
import type { ChatRequest, StreamEvent } from '../ai.stream.types';
import { AiUnavailableError, type AiUsage, type CallConfig, type CallOptions } from '../ai.types';
import { HTTP_OK_MAX, limitsOf, throwIfNotOk } from './http';
import { sseData } from './sse';

const OPENAI_HOST = 'api.openai.com';
const HTTP_BAD_REQUEST = 400;
const STREAM_OPTIONS_HINT = /stream_options/i;

type Chunk = {
  choices?: Array<{ delta?: { content?: unknown }; finish_reason?: unknown }>;
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } | null;
};

function tokenField(baseUrl: string): 'max_completion_tokens' | 'max_tokens' {
  try {
    return new URL(baseUrl).hostname === OPENAI_HOST ? 'max_completion_tokens' : 'max_tokens';
  } catch {
    // An unparsable base URL cannot be the OpenAI host; the fetch will fail as `network`.
    return 'max_tokens';
  }
}

function keyHeader(cfg: CallConfig): Record<string, string> {
  if (!cfg.apiKey) return {};
  return cfg.auth === 'x-api-key'
    ? { 'x-api-key': cfg.apiKey }
    : { authorization: `Bearer ${cfg.apiKey}` };
}

function usageOf(u: Chunk['usage']): AiUsage | null {
  return u && typeof u.prompt_tokens === 'number' && typeof u.completion_tokens === 'number'
    ? { inputTokens: u.prompt_tokens, outputTokens: u.completion_tokens }
    : null;
}

function isAbort(e: unknown): boolean {
  return e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
}

async function open(
  cfg: CallConfig,
  req: ChatRequest,
  maxTokens: number,
  signal: AbortSignal,
  withUsage: boolean,
): Promise<Response> {
  try {
    return await fetch(chatUrl(cfg.baseUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...keyHeader(cfg) },
      body: JSON.stringify({
        model: cfg.model,
        [tokenField(cfg.baseUrl)]: maxTokens,
        stream: true,
        ...(withUsage ? { stream_options: { include_usage: true } } : {}),
        messages: [
          ...(req.system ? [{ role: 'system', content: req.system }] : []),
          ...req.messages,
        ],
      }),
      redirect: 'manual',
      signal,
    });
  } catch (e) {
    throw new AiUnavailableError(isAbort(e) ? 'timeout' : 'network');
  }
}

/** True when a 400 answer names `stream_options`; consumes the body only to look for that word. */
async function rejectsStreamOptions(res: Response): Promise<boolean> {
  if (res.status !== HTTP_BAD_REQUEST) return false;
  const text = await res
    .clone()
    .text()
    .catch(() => '');
  return STREAM_OPTIONS_HINT.test(text);
}

/** Streams one chat answer from an OpenAI-compatible endpoint. */
export async function* streamOpenAiChat(
  cfg: CallConfig,
  req: ChatRequest,
  opts: CallOptions & { signal?: AbortSignal } = {},
): AsyncGenerator<StreamEvent> {
  const { timeoutMs, maxTokens } = limitsOf(cfg, opts);
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
  let res = await open(cfg, req, maxTokens, signal, true);
  let sentUsageOption = true;
  if (res.status > HTTP_OK_MAX && (await rejectsStreamOptions(res))) {
    res = await open(cfg, req, maxTokens, signal, false);
    sentUsageOption = false;
  }
  await throwIfNotOk(res);
  if (!res.body) throw new AiUnavailableError('bad_response');
  let usage: AiUsage | null = null;
  let finish: 'stop' | 'length' = 'stop';
  try {
    for await (const data of sseData(res.body)) {
      let chunk: Chunk;
      try {
        chunk = JSON.parse(data) as Chunk;
      } catch {
        // A non-JSON event is a provider fault; surface the reason only, never the text.
        throw new AiUnavailableError('bad_response');
      }
      const choice = Array.isArray(chunk.choices) ? chunk.choices[0] : undefined;
      const text = choice?.delta?.content;
      if (typeof text === 'string' && text !== '') yield { type: 'delta', text };
      if (choice?.finish_reason === 'length') finish = 'length';
      if (sentUsageOption) usage = usageOf(chunk.usage) ?? usage;
    }
  } catch (e) {
    if (e instanceof AiUnavailableError) throw e;
    throw new AiUnavailableError(isAbort(e) ? 'timeout' : 'network');
  }
  yield { type: 'usage', usage };
  yield { type: 'done', finish };
}
