/**
 * Keyset cursor of the project activity feed across its two sources (H-I3): `project_activity` and
 * the `task_activity` of the project's tasks. The order is `(created_at, source, id)` newest first, so
 * rows of both tables that share one instant still have a single, total order. The cursor is the
 * shared opaque `[sortValue, id]` of `pm/keyset.ts`, with the id written as `<source>:<id>`; a cursor
 * from before H-I3 (plain id) reads as a project row, which is all that feed held.
 */
import { type AnyColumn, type SQL, sql } from 'drizzle-orm';
import { decodeCursor, encodeCursor } from '../pm/keyset';

/** `p` sorts below `t`: at one instant the task rows come first, then the project rows. */
export const ACTIVITY_SOURCES = ['p', 't'] as const;
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

export type ActivityCursor = { at: string; source: ActivitySource; id: string };

// Postgres timestamps (microseconds); a JS `Date` keeps only milliseconds and would repeat or skip rows.
const PG_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}[ T](?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)?$/;

/** True for a timestamp Postgres will accept as `timestamptz`, so a forged cursor is a 422, not a 500. */
export function isCursorTime(s: string): boolean {
  if (!PG_TIMESTAMP.test(s)) return false;
  const day = s.slice(0, 10);
  return new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
}

const isSource = (s: string): s is ActivitySource =>
  (ACTIVITY_SOURCES as readonly string[]).includes(s);

/**
 * Fixed-width UTC text of a `timestamptz` column with every microsecond, e.g.
 * `2026-10-15 10:00:00.123000+00`: it sorts as a string and casts back without loss.
 */
export const atKeySql = (col: AnyColumn): SQL<string> =>
  sql<string>`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US"+00"')`;

export function encodeActivityCursor(c: ActivityCursor): string {
  return encodeCursor(c.at, `${c.source}:${c.id}`);
}

/** The cursor, or null when it was not made by this feed (the caller answers `VALIDATION`). */
export function decodeActivityCursor(cursor: string): ActivityCursor | null {
  const decoded = decodeCursor(cursor);
  if (!decoded.ok) return null;
  const { sortValue, id } = decoded.key;
  if (typeof sortValue !== 'string' || !isCursorTime(sortValue)) return null;
  const colon = id.indexOf(':');
  const prefix = colon > 0 ? id.slice(0, colon) : '';
  if (isSource(prefix) && colon < id.length - 1) {
    return { at: sortValue, source: prefix, id: id.slice(colon + 1) };
  }
  return { at: sortValue, source: 'p', id };
}

/**
 * Rows of `source` that come after the cursor in `(created_at, source, id)` DESC order, written per
 * source so each branch keeps a plain range on its own `created_at` index.
 */
export function afterCursor(
  c: ActivityCursor,
  source: ActivitySource,
  createdAt: AnyColumn,
  id: AnyColumn,
): SQL {
  const at = sql`${c.at}::timestamptz`;
  if (source === c.source) return sql`(${createdAt}, ${id}) < (${at}, ${c.id})`;
  // A source that sorts below the cursor's keeps its rows of the same instant; one above does not.
  return source < c.source ? sql`${createdAt} <= ${at}` : sql`${createdAt} < ${at}`;
}

/**
 * Merges two newest-first branches into one, cut to `limit`. Rows are ordered by `(at, source)`;
 * rows that tie on both come from the same branch, so their order is left as Postgres sorted the
 * ids (its collation, the same one the cursor condition compares with).
 */
export function mergeNewestFirst<T extends { key: Pick<ActivityCursor, 'at' | 'source'> }>(
  a: readonly T[],
  b: readonly T[],
  limit: number,
): T[] {
  const out: T[] = [];
  let i = 0;
  let j = 0;
  while (out.length < limit && (i < a.length || j < b.length)) {
    const x = a[i];
    const y = b[j];
    if (!y || (x && !isBefore(y.key, x.key))) {
      if (x) out.push(x);
      i++;
    } else {
      out.push(y);
      j++;
    }
  }
  return out;
}

/** True when `a` sorts strictly before `b` newest first, i.e. it is later, or at once from a higher source. */
function isBefore(
  a: Pick<ActivityCursor, 'at' | 'source'>,
  b: Pick<ActivityCursor, 'at' | 'source'>,
) {
  return a.at !== b.at ? a.at > b.at : a.source > b.source;
}
