/**
 * Keyset paging of the project list (H-I4, replaces OFFSET + client dedup of PD-03). Every sort is a
 * list of key parts plus `id` as the tie-breaker; the same parts build the ORDER BY, the key the
 * query selects for each row, and the "after this row" condition, so the three cannot drift apart.
 * The cursor is the shared opaque `[sortValue, id]` of `pm/keyset.ts`, `sortValue` being the JSON
 * `[sort, ...values]`: a cursor read for one sort is refused under another.
 */
import { and, asc, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';
import { project } from '../db/schema';
import type { ProjectStatus } from '../pm/enums';
import { decodeCursor, encodeCursor } from '../pm/keyset';
import { isCursorTime } from './project-activity.cursor';

export const PROJECT_SORTS = ['due', 'name', 'recent'] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];

type KeyValue = string | number | null;
type Part = {
  expr: SQL;
  /** What the row's key holds: Postgres text for `expr`, read back with `cast`. */
  key: SQL;
  cast: 'int' | 'date' | 'text' | 'timestamptz';
  dir: 'asc' | 'desc';
  /** `NULLS LAST` on an ascending part; every other part is NOT NULL. */
  nullable?: true;
};

export type ProjectCursor = { sort: ProjectSort; values: KeyValue[]; id: string };

/** Finished or canceled work has no deadline left to meet, so the due-date order puts it after the rest. */
export const SETTLED: readonly ProjectStatus[] = ['completed', 'canceled'];
const settledRank = sql`(CASE WHEN ${inArray(project.status, [...SETTLED])} THEN 1 ELSE 0 END)`;
const lowerName = sql`lower(${project.name})`;

const PARTS: Record<ProjectSort, Part[]> = {
  // A missing due date sorts last: "no deadline" is the least urgent, not the most. A project that is
  // already Selesai/Dibatalkan comes after every open one, whatever its old due date (PRJ-08).
  due: [
    { expr: settledRank, key: settledRank, cast: 'int', dir: 'asc' },
    {
      expr: sql`${project.dueDate}`,
      key: sql`${project.dueDate}::text`,
      cast: 'date',
      dir: 'asc',
      nullable: true,
    },
    { expr: lowerName, key: lowerName, cast: 'text', dir: 'asc' },
  ],
  name: [{ expr: lowerName, key: lowerName, cast: 'text', dir: 'asc' }],
  recent: [
    {
      expr: sql`${project.updatedAt}`,
      // Every microsecond, fixed width: a JS `Date` would drop them and repeat or skip rows.
      key: sql`to_char(${project.updatedAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US"+00"')`,
      cast: 'timestamptz',
      dir: 'desc',
    },
  ],
};

/** ORDER BY of a sort: its parts, then `id` ascending. */
export function orderOf(sort: ProjectSort): SQL[] {
  return [
    ...PARTS[sort].map((p) =>
      p.dir === 'desc'
        ? sql`${p.expr} DESC`
        : sql`${p.expr} ASC${p.nullable ? sql` NULLS LAST` : sql``}`,
    ),
    asc(project.id),
  ];
}

/** The row's key as JSON text (`[v0, v1, ...]`), selected next to the columns for the next cursor. */
export function sortKeySql(sort: ProjectSort): SQL<string> {
  const keys = PARTS[sort].map((p) => p.key);
  return sql<string>`json_build_array(${sql.join(keys, sql`, `)})::text`;
}

const valueSql = (p: Part, v: string | number) => sql`${v}::${sql.raw(p.cast)}`;

function equals(p: Part, v: KeyValue): SQL {
  return v === null ? isNull(p.expr) : sql`${p.expr} = ${valueSql(p, v)}`;
}

/** Strictly after `v` on this part alone. */
function beyond(p: Part, v: KeyValue): SQL {
  if (p.dir === 'desc') return sql`${p.expr} < ${valueSql(p, v ?? '')}`;
  // Ascending, nulls last: after a null only nulls follow, so nothing is strictly beyond it.
  if (v === null) return sql`false`;
  const greater = sql`${p.expr} > ${valueSql(p, v)}`;
  return p.nullable ? (or(greater, isNull(p.expr)) as SQL) : greater;
}

/** Rows that sort after the cursor row: the lexicographic expansion of the key, `id` last. */
export function afterProject(c: ProjectCursor): SQL {
  const parts = PARTS[c.sort];
  const branches: SQL[] = [];
  for (let i = 0; i <= parts.length; i++) {
    const same = parts.slice(0, i).map((p, j) => equals(p, c.values[j] ?? null));
    const part = parts[i];
    const next = part ? beyond(part, c.values[i] ?? null) : sql`${project.id} > ${c.id}`;
    branches.push(and(...same, next) as SQL);
  }
  return or(...branches) as SQL;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (s: string) =>
  DATE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

function validValue(p: Part, v: unknown): v is KeyValue {
  if (v === null) return p.nullable === true;
  switch (p.cast) {
    case 'int':
      return Number.isInteger(v);
    case 'date':
      return typeof v === 'string' && isDay(v);
    case 'timestamptz':
      return typeof v === 'string' && isCursorTime(v);
    case 'text':
      return typeof v === 'string';
  }
}

/** Parses the JSON key a row selected with `sortKeySql`. */
export const parseSortKey = (text: string): KeyValue[] => JSON.parse(text) as KeyValue[];

export function encodeProjectCursor(c: ProjectCursor): string {
  return encodeCursor(JSON.stringify([c.sort, ...c.values]), c.id);
}

/** The cursor for `sort`, or null when it is forged, broken or was read under another sort. */
export function decodeProjectCursor(sort: ProjectSort, cursor: string): ProjectCursor | null {
  const decoded = decodeCursor(cursor);
  if (!decoded.ok || typeof decoded.key.sortValue !== 'string') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(decoded.key.sortValue);
  } catch {
    // Not JSON: the cursor was not produced by encodeProjectCursor.
    return null;
  }
  const parts = PARTS[sort];
  if (!Array.isArray(parsed) || parsed.length !== parts.length + 1 || parsed[0] !== sort) {
    return null;
  }
  const values = parsed.slice(1);
  if (!parts.every((p, i) => validValue(p, values[i]))) return null;
  return { sort, values: values as KeyValue[], id: decoded.key.id };
}
