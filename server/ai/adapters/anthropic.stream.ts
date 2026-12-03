/**
 * Streaming Anthropic Messages chat. Yields `delta` events, then `usage` (null when the provider sent
 * none), then `done` (`max_tokens` maps to `length`). Failures throw `AiUnavailableError` with the
 * same failure kinds as the non-stream adapter; a body or error text is never echoed.
 */
import { messagesUrl } from '../ai.endpoint';
import type { ChatRequest, StreamEvent, StreamFinish } from '../ai.stream.types';
import { AiUnavailableError, type AiUsage, type CallConfig, type CallOptions } from '../ai.types';
import { limitsOf, throwIfNotOk } from './http';
import { sseData } from './sse';

const API_VERSION = '2023-06-01';

type Event = {
  type?: unknown;
  message?: { usage?: { input_tokens?: unknown; output_tokens?: unknown } };
  delta?: { type?: unknown; text?: unknown; stop_reason?: unknown };
  usage?: { input_tokens?: unknown; output_tokens?: unknown };
};

function authHeader(cfg: CallConfig): Record<string, string> {
  return cfg.auth === 'bearer'
    ? { authorization: `Bearer ${cfg.apiKey}` }
    : { 'x-api-key': cfg.apiKey };
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' ? v : undefined;
}

function isAbort(e: unknown): boolean {
  return e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
}

/** Streams one chat answer from the Anthropic Messages API (or an OpenRouter-style endpoint). */
export async function* streamAnthropicChat(
  cfg: CallConfig,
  req: ChatRequest,
  opts: CallOptions & { signal?: AbortSignal } = {},
): AsyncGenerator<StreamEvent> {
  const { timeoutMs, maxTokens } = limitsOf(cfg, opts);
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
  let res: Response;
  try {
    res = await fetch(messagesUrl(cfg.baseUrl), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'anthropic-version': API_VERSION,
        ...authHeader(cfg),
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxTokens,
        stream: true,
        ...(req.system ? { system: req.system } : {}),
        messages: req.messages,
      }),
      redirect: 'manual',
      signal,
    });
  } catch (e) {
    throw new AiUnavailableError(isAbort(e) ? 'timeout' : 'network');
  }
  await throwIfNotOk(res);
  if (!res.body) throw new AiUnavailableError('bad_response');
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;
  let finish: StreamFinish = 'stop';
  try {
    for await (const data of sseData(res.body)) {
      let ev: Event;
      try {
        ev = JSON.parse(data) as Event;
      } catch {
        // A non-JSON event is a provider fault; surface the reason only, never the text.
        throw new AiUnavailableError('bad_response');
      }
      if (ev.type === 'error') throw new AiUnavailableError('bad_response');
      if (ev.type === 'message_start') {
        inputTokens = num(ev.message?.usage?.input_tokens) ?? inputTokens;
        outputTokens = num(ev.message?.usage?.output_tokens) ?? outputTokens;
      } else if (ev.type === 'content_block_delta') {
        const text = ev.delta?.text;
        if (ev.delta?.type === 'text_delta' && typeof text === 'string' && text !== '') {
          yield { type: 'delta', text };
        }
      } else if (ev.type === 'message_delta') {
        if (ev.delta?.stop_reason === 'max_tokens') finish = 'length';
        outputTokens = num(ev.usage?.output_tokens) ?? outputTokens;
        inputTokens = num(ev.usage?.input_tokens) ?? inputTokens;
      }
    }
  } catch (e) {
    if (e instanceof AiUnavailableError) throw e;
    throw new AiUnavailableError(isAbort(e) ? 'timeout' : 'network');
  }
  const usage: AiUsage | null =
    inputTokens !== undefined && outputTokens !== undefined ? { inputTokens, outputTokens } : null;
  yield { type: 'usage', usage };
  yield { type: 'done', finish };
}
