/**
 * Minimal Anthropic Messages API client over `fetch` (no SDK, no new package); also serves
 * OpenRouter, whose Messages endpoint takes the same body with a bearer key. It forces one tool
 * call and returns that call's input as untrusted JSON. Every failure is an `AiUnavailableError`
 * whose message carries only a reason and a status number: never the prompt, the answer or the
 * provider's error body, so nothing the user wrote can reach a log through here. Token counts are
 * handed to an optional `onUsage` so the draft services can log what each call cost (H-C14). The user
 * message may carry image blocks (meeting photos), and a call may raise its own timeout/token ceiling.
 */
import type { AiConfig } from './ai.config';

const API_VERSION = '2023-06-01';
const MESSAGES_PATH = '/v1/messages';
const HTTP_OK_MAX = 299;
const HTTP_RATE_LIMITED = 429;
const HTTP_SERVER_ERROR_MIN = 500;
// Same ceilings as `ai.config.ts` (MAX_TIMEOUT_MS, MAX_MAX_TOKENS): a per-call override may raise
// the default but never past what the environment itself may ask for.
const CALL_TIMEOUT_CEILING_MS = 60_000;
const CALL_MAX_TOKENS_CEILING = 8_000;

export type AiFailure =
  | 'timeout'
  | 'network'
  | 'rate_limited'
  | 'http_client'
  | 'http_server'
  | 'bad_response'
  | 'truncated';

/** The provider could not give a usable answer; the caller falls back to the form. */
export class AiUnavailableError extends Error {
  constructor(
    readonly reason: AiFailure,
    readonly httpStatus: number | null = null,
  ) {
    super(`AI provider unavailable: ${reason}${httpStatus ? ` (${httpStatus})` : ''}`);
    this.name = 'AiUnavailableError';
  }
}

/** Image types the Messages API reads. */
export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

/** One part of the user message: text, or an image sent inline as base64. */
export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: ImageMediaType; data: string } };

export type ToolCall = {
  system: string;
  /** A plain string, or blocks when the message carries an image (photo of the minutes). */
  user: string | ContentBlock[];
  tool: { name: string; description: string; input_schema: unknown };
};

/** Per-call overrides of the configured timeout and token ceiling (a photo needs longer than a story). */
export type CallOptions = { timeoutMs?: number; maxTokens?: number };

/** Billed tokens of one call, as the provider reported them. */
export type AiUsage = { inputTokens: number; outputTokens: number };

type MessagesResponse = {
  stop_reason?: unknown;
  content?: Array<{ type?: unknown; name?: unknown; input?: unknown }>;
  usage?: { input_tokens?: unknown; output_tokens?: unknown };
};

/** The usage block when both counts are numbers; a provider that omits it reports nothing. */
function usageOf(data: MessagesResponse | null | undefined): AiUsage | null {
  const inputTokens = data?.usage?.input_tokens;
  const outputTokens = data?.usage?.output_tokens;
  return typeof inputTokens === 'number' && typeof outputTokens === 'number'
    ? { inputTokens, outputTokens }
    : null;
}

/** A positive whole override capped at `ceiling`, else the configured value. */
function pick(override: number | undefined, configured: number, ceiling: number): number {
  return override !== undefined && Number.isInteger(override) && override > 0
    ? Math.min(override, ceiling)
    : configured;
}

function failureOfStatus(code: number): AiFailure {
  if (code === HTTP_RATE_LIMITED) return 'rate_limited';
  return code >= HTTP_SERVER_ERROR_MIN ? 'http_server' : 'http_client';
}

/** The key in the header its provider expects (Anthropic `x-api-key`, OpenRouter bearer). */
function authHeader(cfg: AiConfig): Record<string, string> {
  return cfg.auth === 'bearer'
    ? { authorization: `Bearer ${cfg.apiKey}` }
    : { 'x-api-key': cfg.apiKey };
}

/**
 * Sends one request and returns the `input` of the forced tool call; throws `AiUnavailableError`
 * otherwise. `onUsage` hears the billed tokens before the answer is judged, so a truncated call is
 * counted too. `opts` overrides the configured timeout and `max_tokens` for this call only.
 */
export async function callTool(
  cfg: AiConfig,
  call: ToolCall,
  onUsage?: (usage: AiUsage) => void,
  opts: CallOptions = {},
): Promise<unknown> {
  const timeoutMs = pick(opts.timeoutMs, cfg.timeoutMs, CALL_TIMEOUT_CEILING_MS);
  const maxTokens = pick(opts.maxTokens, cfg.maxTokens, CALL_MAX_TOKENS_CEILING);
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}${MESSAGES_PATH}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...authHeader(cfg),
        'anthropic-version': API_VERSION,
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxTokens,
        system: call.system,
        messages: [{ role: 'user', content: call.user }],
        tools: [call.tool],
        tool_choice: { type: 'tool', name: call.tool.name },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw new AiUnavailableError(timedOut ? 'timeout' : 'network');
  }
  if (res.status > HTTP_OK_MAX)
    throw new AiUnavailableError(failureOfStatus(res.status), res.status);

  let data: MessagesResponse;
  try {
    data = (await res.json()) as MessagesResponse;
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw new AiUnavailableError(timedOut ? 'timeout' : 'bad_response');
  }
  const usage = usageOf(data);
  if (usage) onUsage?.(usage);
  // A cut-off tool input is half a JSON object at best; never read it.
  if (data?.stop_reason === 'max_tokens') throw new AiUnavailableError('truncated');
  const block = Array.isArray(data?.content)
    ? data.content.find((b) => b?.type === 'tool_use' && b.name === call.tool.name)
    : undefined;
  if (!block) throw new AiUnavailableError('bad_response');
  return block.input;
}
