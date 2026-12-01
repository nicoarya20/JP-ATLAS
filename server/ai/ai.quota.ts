/** Daily AI quotas from the ledger, counted per day in the team time zone. */
import { and, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db';
import { aiUsageEvent } from '../db/schema.ai-usage';
import { currentTeamTimeZone } from '../metrics/team-zone';
import { getAiPolicy } from './ai.policy.repo';
import type { AiCallCtx } from './ai.run.types';

/** The call is over a daily limit; `resetAt` is the next local midnight. */
export class AiQuotaError extends Error {
  readonly code = 'AI_QUOTA_EXCEEDED';
  constructor(readonly resetAt: Date) {
    super(`AI daily quota exceeded until ${resetAt.toISOString()}`);
    this.name = 'AiQuotaError';
  }
}

const DAY_MS = 86_400_000;

/** Milliseconds the zone is ahead of UTC at the given instant. */
function zoneOffsetMs(zone: string, at: Date): number {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The UTC instant of 00:00 on the given local calendar day in the zone. */
export function localMidnight(zone: string, year: number, month: number, day: number): Date {
  const wall = Date.UTC(year, month - 1, day);
  let guess = wall - zoneOffsetMs(zone, new Date(wall));
  guess = wall - zoneOffsetMs(zone, new Date(guess));
  return new Date(guess);
}

/** Start of the local day containing `now` and the next local midnight, in an explicit zone. */
export function dayWindowIn(zone: string, now: Date): { start: Date; resetAt: Date } {
  const local = new Date(now.getTime() + zoneOffsetMs(zone, now));
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth() + 1;
  const d = local.getUTCDate();
  const start = localMidnight(zone, y, m, d);
  // Next calendar day computed on the wall clock, so a 23/25 hour day still ends at midnight.
  const resetAt = localMidnight(zone, y, m, d + 1);
  return {
    start,
    resetAt: resetAt.getTime() > start.getTime() ? resetAt : new Date(start.getTime() + DAY_MS),
  };
}

/** Start of today and the next midnight in the team time zone. */
export async function quotaDayWindow(
  now: Date = new Date(),
): Promise<{ start: Date; resetAt: Date }> {
  return dayWindowIn(currentTeamTimeZone(), now);
}

/**
 * Resolves when the call fits the daily limits; throws `AiQuotaError` otherwise.
 * Feature quotas are a soft limit: ledger rows are written fire-and-forget, so concurrent calls can
 * slip past by a few. The assistant limit is exact: it is enforced by `ai_turn` admission under an
 * advisory lock (`server/assistant/assistant.turn.ts`).
 */
export async function admitCall(ctx: AiCallCtx): Promise<void> {
  const policy = await getAiPolicy();
  const featureLimit = policy.featureDailyCalls[ctx.feature] ?? null;
  const cap = policy.globalDailyTokenCap;
  const checkUser = ctx.source === 'feature' && ctx.userId !== null && featureLimit !== null;
  if (!checkUser && cap === null) return;

  const { start, resetAt } = await quotaDayWindow();
  const since = start.toISOString();
  if (checkUser) {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(aiUsageEvent)
      .where(
        and(
          eq(aiUsageEvent.userId, ctx.userId as string),
          eq(aiUsageEvent.feature, ctx.feature),
          eq(aiUsageEvent.attempt, 1),
          eq(aiUsageEvent.source, 'feature'),
          gte(aiUsageEvent.createdAt, sql`${since}::timestamptz`),
        ),
      );
    if ((row?.n ?? 0) >= (featureLimit as number)) throw new AiQuotaError(resetAt);
  }
  if (cap !== null) {
    const [row] = await db
      .select({
        t: sql<number>`coalesce(sum(coalesce(${aiUsageEvent.inputTokens},0) + coalesce(${aiUsageEvent.outputTokens},0)),0)::float8`,
      })
      .from(aiUsageEvent)
      .where(gte(aiUsageEvent.createdAt, sql`${since}::timestamptz`));
    if ((row?.t ?? 0) >= cap) throw new AiQuotaError(resetAt);
  }
}
