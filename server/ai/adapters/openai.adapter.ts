/**
 * OpenAI-compatible Chat Completions adapter (OpenAI, Gemini `/v1beta/openai`, DeepSeek, Ollama
 * `/v1`). Unlike the Anthropic adapter, `baseUrl` already includes its version segment (`/v1` or
 * equivalent); this adapter appends only `/chat/completions`. Prompt builders keep the
 * Anthropic-style `ToolCall`; it is translated here. Failures never carry content or provider bodies.
 */

import { chatUrl } from '../ai.endpoint';
import type {
  AiAdapter,
  AiUsage,
  CallConfig,
  CallOptions,
  ContentBlock,
  ToolCall,
} from '../ai.types';
import { AiUnavailableError } from '../ai.types';
import { limitsOf, postJson, readJson, throwIfNotOk } from './http';

const OPENAI_HOST = 'api.openai.com';

type ChatResponse = {
  choices?: Array<{
    finish_reason?: unknown;
    message?: { tool_calls?: Array<{ function?: { name?: unknown; arguments?: unknown } }> };
  }>;
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
};

function partOf(b: ContentBlock) {
  return b.type === 'text'
    ? { type: 'text', text: b.text }
    : {
        type: 'image_url',
        image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` },
      };
}

function usageOf(data: ChatResponse | null | undefined): AiUsage | null {
  const inputTokens = data?.usage?.prompt_tokens;
  const outputTokens = data?.usage?.completion_tokens;
  return typeof inputTokens === 'number' && typeof outputTokens === 'number'
    ? { inputTokens, outputTokens }
    : null;
}

/** OpenAI itself wants `max_completion_tokens`; compatible hosts still expect `max_tokens`. */
function tokenField(baseUrl: string): 'max_completion_tokens' | 'max_tokens' {
  try {
    return new URL(baseUrl).hostname === OPENAI_HOST ? 'max_completion_tokens' : 'max_tokens';
  } catch {
    // An unparsable base URL cannot be the OpenAI host; the fetch will fail as `network`.
    return 'max_tokens';
  }
}

/** The key in the header the slot chose (bearer unless `x-api-key`); no header when keyless. */
export function keyHeader(cfg: CallConfig): Record<string, string> {
  if (!cfg.apiKey) return {};
  return cfg.auth === 'x-api-key'
    ? { 'x-api-key': cfg.apiKey }
    : { authorization: `Bearer ${cfg.apiKey}` };
}

/** Sends one request and returns the parsed arguments of the forced function call. */
export async function callOpenAiTool(
  cfg: CallConfig,
  call: ToolCall,
  onUsage?: (usage: AiUsage) => void,
  opts: CallOptions = {},
): Promise<unknown> {
  const { timeoutMs, maxTokens } = limitsOf(cfg, opts);
  const { name, description, input_schema } = call.tool;
  const res = await postJson(
    chatUrl(cfg.baseUrl),
    keyHeader(cfg),
    {
      model: cfg.model,
      [tokenField(cfg.baseUrl)]: maxTokens,
      messages: [
        ...(call.system ? [{ role: 'system', content: call.system }] : []),
        {
          role: 'user',
          content: typeof call.user === 'string' ? call.user : call.user.map(partOf),
        },
      ],
      tools: [{ type: 'function', function: { name, description, parameters: input_schema } }],
      tool_choice: { type: 'function', function: { name } },
    },
    timeoutMs,
  );
  await throwIfNotOk(res);
  const data = await readJson<ChatResponse>(res);
  const usage = usageOf(data);
  if (usage) onUsage?.(usage);
  const choice = Array.isArray(data?.choices) ? data.choices[0] : undefined;
  // A cut-off arguments string is half a JSON object at best; never read it.
  if (choice?.finish_reason === 'length') throw new AiUnavailableError('truncated');
  const fn = choice?.message?.tool_calls?.[0]?.function;
  if (!fn || fn.name !== name || typeof fn.arguments !== 'string') {
    throw new AiUnavailableError('bad_response');
  }
  try {
    return JSON.parse(fn.arguments);
  } catch {
    // Malformed arguments are a provider fault; surface the reason only, never the text.
    throw new AiUnavailableError('bad_response');
  }
}

export const openAiAdapter: AiAdapter = { callTool: callOpenAiTool };
