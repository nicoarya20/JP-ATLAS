// STUB(F0): implemented by B1 in Wave 1 — docs/plans/ai-phase-bcd.md
/** The single entry point for AI calls: quota, failover chain, breaker, adapter and ledger. */
import { callTool } from './ai.client';
import { resolveAi } from './ai.resolve';
import type { AiCallCtx } from './ai.run.types';
import { streamChat } from './ai.stream';
import type { ChatRequest, StreamEvent } from './ai.stream.types';
import type { AiUsage, CallOptions, ResolvedAi, ToolCall } from './ai.types';

export type { AiCallCtx, AiCallSource } from './ai.run.types';

/** The tool input the provider returned, the settings that produced it and the billed tokens. */
export type RunResult = { value: unknown; cfg: ResolvedAi; usage: AiUsage | null };

/** No provider is configured for the feature (the failover chain is empty). */
export class AiNotConfiguredError extends Error {
  constructor(readonly feature: AiCallCtx['feature']) {
    super(`AI is not configured for feature ${feature}`);
    this.name = 'AiNotConfiguredError';
  }
}

async function resolveOrThrow(ctx: AiCallCtx): Promise<ResolvedAi> {
  const cfg = await resolveAi(ctx.feature);
  if (!cfg) throw new AiNotConfiguredError(ctx.feature);
  return cfg;
}

/** Runs one forced tool call for `ctx.feature`; throws `AiNotConfiguredError` or `AiUnavailableError`. */
export async function runTool(
  ctx: AiCallCtx,
  call: ToolCall,
  opts: CallOptions = {},
): Promise<RunResult> {
  const cfg = await resolveOrThrow(ctx);
  let usage: AiUsage | null = null;
  const value = await callTool(
    cfg,
    call,
    (u) => {
      usage = u;
    },
    opts,
  );
  return { value, cfg, usage };
}

/** Streams one chat answer for `ctx.feature`; throws like `runTool`. */
export async function* runStream(
  ctx: AiCallCtx,
  req: ChatRequest,
  opts: CallOptions & { signal: AbortSignal },
): AsyncGenerator<StreamEvent> {
  const cfg = await resolveOrThrow(ctx);
  yield* streamChat(cfg, req, opts);
}
