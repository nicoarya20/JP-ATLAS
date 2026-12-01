/** Streaming chat call: picks the stream adapter by `cfg.adapter` (absent means Anthropic). */
import { streamAnthropicChat } from './adapters/anthropic.stream';
import { streamOpenAiChat } from './adapters/openai.stream';
import type { ChatRequest, StreamEvent } from './ai.stream.types';
import {
  type AiAdapterKind,
  AiUnavailableError,
  type CallConfig,
  type CallOptions,
  type ResolvedAi,
} from './ai.types';

type StreamAdapter = (
  cfg: CallConfig,
  req: ChatRequest,
  opts: CallOptions & { signal?: AbortSignal },
) => AsyncGenerator<StreamEvent>;

const ADAPTERS: Record<AiAdapterKind, StreamAdapter> = {
  anthropic_messages: streamAnthropicChat,
  openai_chat: streamOpenAiChat,
};

/** Streams one text-only chat answer; throws `AiUnavailableError` on failure. */
export async function* streamChat(
  cfg: ResolvedAi,
  req: ChatRequest,
  opts: CallOptions & { signal?: AbortSignal },
): AsyncGenerator<StreamEvent> {
  const adapter = Object.hasOwn(ADAPTERS, cfg.adapter ?? 'anthropic_messages')
    ? ADAPTERS[cfg.adapter ?? 'anthropic_messages']
    : undefined;
  if (!adapter) throw new AiUnavailableError('unsupported');
  yield* adapter(cfg, req, opts);
}
