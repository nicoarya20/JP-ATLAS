/**
 * Shared AI types: the internal tool-call shape (Anthropic-style, so the prompt builders never
 * change), the failure union, and the resolved config an adapter receives.
 */
import type { AiConfig } from './ai.config';

export type AiAdapterKind =
  | 'anthropic_messages'
  | 'openai_chat'
  | 'openai_transcription'
  | 'assemblyai_transcription';

export type AiFailure =
  | 'timeout'
  | 'network'
  | 'rate_limited'
  | 'auth'
  | 'not_found'
  | 'unsupported'
  | 'http_client'
  | 'http_server'
  | 'bad_response'
  | 'truncated'
  /** The provider refused the upload for its size (HTTP 413), e.g. a recording over its file limit. */
  | 'too_large'
  /** Every candidate in the chain is skipped by an open breaker; no provider was called. */
  | 'breaker_open';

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

/** Image types the providers read. */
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

/** The settings one call runs with; `adapter` absent means `anthropic_messages` (env-era config). */
export type ResolvedAi = AiConfig & {
  adapter: AiAdapterKind;
  source: 'db' | 'default' | 'env';
  slotId: string | null;
};

/** What `callTool` accepts: a full `ResolvedAi`, or the legacy `AiConfig` without the new fields. */
export type CallConfig = AiConfig & Partial<Pick<ResolvedAi, 'adapter' | 'source' | 'slotId'>>;

/** One wire protocol: forces one tool call and returns its input; throws `AiUnavailableError`. */
export interface AiAdapter {
  callTool(
    cfg: CallConfig,
    call: ToolCall,
    onUsage?: (usage: AiUsage) => void,
    opts?: CallOptions,
  ): Promise<unknown>;
}
