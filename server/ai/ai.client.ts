/** Entry point for AI calls: picks the wire adapter by `cfg.adapter` (absent means Anthropic). */
import { anthropicAdapter } from './adapters/anthropic.adapter';
import { openAiAdapter } from './adapters/openai.adapter';
import { foldToolCall } from './ai.system-fold';
import type {
  AiAdapter,
  AiAdapterKind,
  AiUsage,
  CallConfig,
  CallOptions,
  ToolCall,
} from './ai.types';
import { AiUnavailableError } from './ai.types';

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
export { AiUnavailableError };

/** A speech slot cannot force a tool call; it is driven by its own adapter (transcribe, diarize) instead. */
const transcriptionAdapter: AiAdapter = {
  callTool: () => Promise.reject(new AiUnavailableError('unsupported')),
};

const ADAPTERS: Record<AiAdapterKind, AiAdapter> = {
  anthropic_messages: anthropicAdapter,
  openai_chat: openAiAdapter,
  openai_transcription: transcriptionAdapter,
  assemblyai_transcription: transcriptionAdapter,
};

/** Forces one tool call through the configured adapter; throws `AiUnavailableError` on failure. */
export function callTool(
  cfg: CallConfig,
  call: ToolCall,
  onUsage?: (usage: AiUsage) => void,
  opts: CallOptions = {},
): Promise<unknown> {
  const sent = cfg.systemInUser ? foldToolCall(call) : call;
  return ADAPTERS[cfg.adapter ?? 'anthropic_messages'].callTool(cfg, sent, onUsage, opts);
}
