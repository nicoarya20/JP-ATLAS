/**
 * Anthropic Messages adapter over `fetch` (no SDK); also serves OpenRouter, whose Messages endpoint
 * takes the same body with a bearer key. `baseUrl` stays the bare host (`https://api.anthropic.com`):
 * this adapter appends `/v1/messages` (or `/messages` when the base already ends in `/v1`, see `ai.endpoint.ts`). Failures carry only a reason and a status number, never the
 * prompt, the answer or the provider's error body.
 */

import { messagesUrl } from '../ai.endpoint';
import type { AiAdapter, AiUsage, CallConfig, CallOptions, ToolCall } from '../ai.types';
import { AiUnavailableError } from '../ai.types';
import { limitsOf, postJson, readJson, throwIfNotOk } from './http';

const API_VERSION = '2023-06-01';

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

/** The key in the header its provider expects (Anthropic `x-api-key`, OpenRouter bearer). */
function authHeader(cfg: CallConfig): Record<string, string> {
  return cfg.auth === 'bearer'
    ? { authorization: `Bearer ${cfg.apiKey}` }
    : { 'x-api-key': cfg.apiKey };
}

/**
 * Sends one request and returns the `input` of the forced tool call; throws `AiUnavailableError`
 * otherwise. `onUsage` hears the billed tokens before the answer is judged, so a truncated call is
 * counted too. `opts` overrides the configured timeout and `max_tokens` for this call only.
 */
export async function callAnthropicTool(
  cfg: CallConfig,
  call: ToolCall,
  onUsage?: (usage: AiUsage) => void,
  opts: CallOptions = {},
): Promise<unknown> {
  const { timeoutMs, maxTokens } = limitsOf(cfg, opts);
  const res = await postJson(
    messagesUrl(cfg.baseUrl),
    { ...authHeader(cfg), 'anthropic-version': API_VERSION },
    {
      model: cfg.model,
      max_tokens: maxTokens,
      ...(call.system ? { system: call.system } : {}),
      messages: [{ role: 'user', content: call.user }],
      tools: [call.tool],
      tool_choice: { type: 'tool', name: call.tool.name },
    },
    timeoutMs,
  );
  await throwIfNotOk(res);
  const data = await readJson<MessagesResponse>(res);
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

export const anthropicAdapter: AiAdapter = { callTool: callAnthropicTool };
