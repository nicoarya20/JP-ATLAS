// STUB(F0): implemented by D1 in Wave 1 — docs/plans/ai-phase-bcd.md
/** Streaming chat call through the configured adapter. */
import type { ChatRequest, StreamEvent } from './ai.stream.types';
import { AiUnavailableError, type CallOptions, type ResolvedAi } from './ai.types';

/** Streams one text-only chat answer; throws `AiUnavailableError` on failure. */
// biome-ignore lint/correctness/useYield: the F0 stub only throws; D1 replaces the body with the real stream.
export async function* streamChat(
  _cfg: ResolvedAi,
  _req: ChatRequest,
  _opts: CallOptions & { signal?: AbortSignal },
): AsyncGenerator<StreamEvent> {
  throw new AiUnavailableError('unsupported');
}
