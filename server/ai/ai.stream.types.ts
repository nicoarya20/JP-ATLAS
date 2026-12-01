/** Streaming chat contract shared by the stream adapters, `ai.run.ts` and the assistant (frozen by F0). */
import type { AiUsage } from './ai.types';

/** One chat turn; the system prompt travels separately in `ChatRequest`. */
export type ChatMessage = { role: 'user' | 'assistant'; content: string };

/** A text-only chat request: the system prompt plus the conversation so far. */
export type ChatRequest = { system: string; messages: ChatMessage[] };

/** Why the stream ended: a natural stop, or the token ceiling. */
export type StreamFinish = 'stop' | 'length';

/** What a stream yields; failures are thrown as `AiUnavailableError`, never yielded. */
export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'usage'; usage: AiUsage | null }
  | { type: 'done'; finish: StreamFinish };
