/** Read side of the AI usage ledger: totals, daily series, by feature and model, error list. */
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db';
import { aiModelPrice, aiUsageEvent } from '../db/schema.ai-usage';
import { currentTeamTimeZone } from '../metrics/team-zone';
import { dayWindowIn, localMidnight } from './ai.quota';

export const DEFAULT_RANGE_DAYS = 14;
export const MAX_RANGE_DAYS = 90;
const CURSOR_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
export const ERRORS_PAGE_DEFAULT = 20;
export const ERRORS_PAGE_MAX = 50;

export type Totals = {
  calls: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  /** Billed speech-to-text seconds (0 when there were none). */
  audioSeconds: number;
  costUsd: number;
};
export type DailyPoint = {
  date: string;
  calls: number;
  tokens: number;
  audioSeconds: number;
  costUsd: number;
  errors: number;
};
export type FeatureRow = {
  feature: string;
  calls: number;
  tokens: number;
  audioSeconds: number;
  costUsd: number | null;
  errors: number;
};
export type ModelRow = {
  model: string;
  adapter: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  audioSeconds: number;
  costUsd: number | null;
  priced: boolean;
};
export type UsageReport = {
  range: number;
  zone: string;
  today: Totals;
  month: Totals;
  daily: DailyPoint[];
  byFeature: FeatureRow[];
  byModel: ModelRow[];
  unpricedModels: string[];
};
export type ErrorItem = {
  id: string;
  createdAt: string;
  feature: string;
  adapter: string;
  model: string;
  source: string;
  attempt: number;
  failureKind: string | null;
  httpStatus: number | null;
  latencyMs: number;
};

const callsF = sql<number>`count(*) filter (where ${aiUsageEvent.attempt} = 1)::int`;
const errorsF = sql<number>`count(*) filter (where ${aiUsageEvent.status} = 'error')::int`;
const inTok = sql<number>`coalesce(sum(${aiUsageEvent.inputTokens}),0)::float8`;
const outTok = sql<number>`coalesce(sum(${aiUsageEvent.outputTokens}),0)::float8`;
const audioSec = sql<number>`coalesce(sum(${aiUsageEvent.audioSeconds}),0)::float8`;
const cost = sql<number>`coalesce(sum(${aiUsageEvent.costUsd}),0)::float8`;
const costOrNull = sql<number | null>`sum(${aiUsageEvent.costUsd})::float8`;
const since = (d: Date) => gte(aiUsageEvent.createdAt, sql`${d.toISOString()}::timestamptz`);

/** Parses `?range=14d` (`Nd`, 1..90); anything else falls back to 14. */
export function parseRange(raw: string | undefined): number {
  const m = /^(\d{1,3})d$/.exec(raw ?? '');
  const n = m ? Number(m[1]) : DEFAULT_RANGE_DAYS;
  return n >= 1 && n <= MAX_RANGE_DAYS ? n : DEFAULT_RANGE_DAYS;
}

function localParts(zone: string, at: Date): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(at);
  const n = (t: string) => Number(parts.find((x) => x.type === t)?.value);
  return { y: n('year'), m: n('month'), d: n('day') };
}

async function totalsSince(from: Date): Promise<Totals> {
  const [r] = await db
    .select({
      calls: callsF,
      errors: errorsF,
      inputTokens: inTok,
      outputTokens: outTok,
      audioSeconds: audioSec,
      costUsd: cost,
    })
    .from(aiUsageEvent)
    .where(since(from));
  return r ?? { calls: 0, errors: 0, inputTokens: 0, outputTokens: 0, audioSeconds: 0, costUsd: 0 };
}

/** Builds the full usage report for the last `range` local days (today included). */
export async function usageReport(range: number, now: Date = new Date()): Promise<UsageReport> {
  const zone = currentTeamTimeZone();
  const { y, m, d } = localParts(zone, now);
  const todayStart = dayWindowIn(zone, now).start;
  const monthStart = localMidnight(zone, y, m, 1);
  const rangeStart = localMidnight(zone, y, m, d - (range - 1));
  const dayKey = sql<string>`to_char(${aiUsageEvent.createdAt} at time zone ${zone}, 'YYYY-MM-DD')`;

  const [today, month, dailyRows, featureRows, modelRows] = await Promise.all([
    totalsSince(todayStart),
    totalsSince(monthStart),
    db
      .select({
        date: dayKey,
        calls: callsF,
        errors: errorsF,
        tokens: sql<number>`(coalesce(sum(${aiUsageEvent.inputTokens}),0) + coalesce(sum(${aiUsageEvent.outputTokens}),0))::float8`,
        audioSeconds: audioSec,
        costUsd: cost,
      })
      .from(aiUsageEvent)
      .where(since(rangeStart))
      .groupBy(sql`1`),
    db
      .select({
        feature: aiUsageEvent.feature,
        calls: callsF,
        errors: errorsF,
        tokens: sql<number>`(coalesce(sum(${aiUsageEvent.inputTokens}),0) + coalesce(sum(${aiUsageEvent.outputTokens}),0))::float8`,
        audioSeconds: audioSec,
        costUsd: costOrNull,
      })
      .from(aiUsageEvent)
      .where(since(rangeStart))
      .groupBy(aiUsageEvent.feature)
      .orderBy(desc(callsF)),
    db
      .select({
        model: aiUsageEvent.model,
        adapter: aiUsageEvent.adapter,
        calls: callsF,
        inputTokens: inTok,
        outputTokens: outTok,
        audioSeconds: audioSec,
        costUsd: costOrNull,
        priceId: sql<string | null>`max(${aiModelPrice.id})`,
      })
      .from(aiUsageEvent)
      .leftJoin(aiModelPrice, eq(aiModelPrice.model, aiUsageEvent.model))
      .where(since(rangeStart))
      .groupBy(aiUsageEvent.model, aiUsageEvent.adapter)
      .orderBy(desc(callsF)),
  ]);

  const byDate = new Map(dailyRows.map((r) => [r.date, r]));
  const daily: DailyPoint[] = Array.from({ length: range }, (_, i) => {
    const date = new Date(Date.UTC(y, m - 1, d - (range - 1) + i)).toISOString().slice(0, 10);
    const r = byDate.get(date);
    return {
      date,
      calls: r?.calls ?? 0,
      tokens: r?.tokens ?? 0,
      audioSeconds: r?.audioSeconds ?? 0,
      costUsd: r?.costUsd ?? 0,
      errors: r?.errors ?? 0,
    };
  });
  const byModel: ModelRow[] = modelRows.map(({ priceId, ...r }) => ({
    ...r,
    priced: priceId !== null,
  }));
  const unpriced = new Set(byModel.filter((r) => !r.priced).map((r) => r.model));
  return {
    range,
    zone,
    today,
    month,
    daily,
    byFeature: featureRows,
    byModel,
    unpricedModels: [...unpriced].sort(),
  };
}

/** One page of failed attempts, newest first; `cursor` is the opaque `nextCursor` of the previous page. */
export async function usageErrors(
  cursor: string | undefined,
  limit: number,
): Promise<{ items: ErrorItem[]; nextCursor: string | null }> {
  const take = Math.min(Math.max(limit, 1), ERRORS_PAGE_MAX);
  const key = sql<string>`to_char(${aiUsageEvent.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
  const [ts, id] = (cursor ?? '').split('|');
  const after =
    ts && id && CURSOR_TS.test(ts)
      ? sql`(${aiUsageEvent.createdAt}, ${aiUsageEvent.id}) < (${ts}::timestamptz, ${id})`
      : undefined;
  const rows = await db
    .select({ row: aiUsageEvent, key })
    .from(aiUsageEvent)
    .where(and(eq(aiUsageEvent.status, 'error'), after))
    .orderBy(desc(aiUsageEvent.createdAt), desc(aiUsageEvent.id))
    .limit(take + 1);
  const page = rows.slice(0, take);
  const last = page[page.length - 1];
  return {
    items: page.map(({ row: r }) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      feature: r.feature,
      adapter: r.adapter,
      model: r.model,
      source: r.source,
      attempt: r.attempt,
      failureKind: r.failureKind,
      httpStatus: r.httpStatus,
      latencyMs: r.latencyMs,
    })),
    nextCursor: rows.length > take && last ? `${last.key}|${last.row.id}` : null,
  };
}
