/** Keyset-paginated reads of the failover event log for /dev/ai. */
import { desc, sql } from 'drizzle-orm';
import { db } from '../db';
import { aiFailoverEvent } from '../db/schema';
import { AI_FEATURE_LABEL } from './ai.features';

export type FailoverListItem = {
  id: string;
  createdAt: string;
  feature: string;
  featureLabel: string;
  turnId: string | null;
  fromSlotId: string | null;
  toSlotId: string | null;
  failureKind: string;
  httpStatus: number | null;
  outcome: 'recovered' | 'exhausted';
};

export const DEFAULT_FAILOVER_PAGE = 20;
export const MAX_FAILOVER_PAGE = 100;

// The session is UTC, so PG renders timestamptz as `YYYY-MM-DD HH:MM:SS[.ffffff]+00`.
const PG_TS = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?\+00$/;

/** Opaque cursor of the last row of a page; keeps microseconds by carrying PG's own text form. */
function encodeCursor(ts: string, id: string): string {
  return Buffer.from(JSON.stringify([ts, id])).toString('base64url');
}

/** Decodes a cursor; null when it was not produced by `encodeCursor`. */
export function decodeCursor(raw: string): { ts: string; id: string } | null {
  try {
    const v: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!Array.isArray(v) || typeof v[0] !== 'string' || typeof v[1] !== 'string') return null;
    return PG_TS.test(v[0]) && v[1].length > 0 && v[1].length <= 64 ? { ts: v[0], id: v[1] } : null;
  } catch {
    return null;
  }
}

/** One page of failover events, newest first; `nextCursor` is null on the last page. */
export async function listFailovers(
  cursor: { ts: string; id: string } | null,
  limit: number,
): Promise<{ items: FailoverListItem[]; nextCursor: string | null }> {
  const e = aiFailoverEvent;
  const rows = await db
    .select({ row: e, ts: sql<string>`${e.createdAt}::text` })
    .from(e)
    .where(
      cursor
        ? sql`(${e.createdAt}, ${e.id}) < (${cursor.ts}::timestamptz, ${cursor.id})`
        : undefined,
    )
    .orderBy(desc(e.createdAt), desc(e.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page.map(({ row }) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      feature: row.feature,
      featureLabel: AI_FEATURE_LABEL[row.feature],
      turnId: row.turnId,
      fromSlotId: row.fromSlotId,
      toSlotId: row.toSlotId,
      failureKind: row.failureKind,
      httpStatus: row.httpStatus,
      outcome: row.outcome,
    })),
    nextCursor: rows.length > limit && last ? encodeCursor(last.ts, last.row.id) : null,
  };
}
