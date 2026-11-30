/** Entry point for AI calls: picks the wire adapter by `cfg.adapter` (absent means Anthropic). */
import { anthropicAdapter } from './adapters/anthropic.adapter';
import { openAiAdapter } from './adapters/openai.adapter';
import type {
  AiAdapter,
  AiAdapterKind,
  AiUsage,
  CallConfig,
  CallOptions,
  ToolCall,
} from './ai.types';

export { AiUnavailableError } from './ai.types';
export type {
  AiAdapter,
  AiAdapterKind,
  AiFailure,
  AiUsage,
  CallConfig,
  CallOptions,
  ContentBlock,
  ImageMediaType,
  ResolvedAi,
  ToolCall,
} from './ai.types';

const ADAPTERS: Record<AiAdapterKind, AiAdapter> = {
  anthropic_messages: anthropicAdapter,
  openai_chat: openAiAdapter,
};

/** Forces one tool call through the configured adapter; throws `AiUnavailableError` on failure. */
export function callTool(
  cfg: CallConfig,
  call: ToolCall,
  onUsage?: (usage: AiUsage) => void,
  opts: CallOptions = {},
): Promise<unknown> {
  return ADAPTERS[cfg.adapter ?? 'anthropic_messages'].callTool(cfg, call, onUsage, opts);
}
