/**
 * Project list (S1-02, KB-9): visibility, filters, sort, the "needs attention" filter and the optional
 * plan for the Gantt view. At most 7 statements per call whatever the page size (R04 §3.7): tasks,
 * memberships, milestones, overrides and plans are fetched for the whole page at once, never per project.
 * Pages by keyset (H-I4, `project-list.keyset.ts`); `offset` stays for the old `page` parameter.
 */

import { and, count, eq, ilike, inArray, notInArray, type SQL } from 'drizzle-orm';
import type { RequestedListScope } from '../access/project.policy';
import { clampListScope, projectListScope } from '../access/project.policy';
import type { Principal } from '../access/types';
import { db } from '../db';
import { profile, project, projectMember, user } from '../db/schema';
import type { Locale } from '../locale';
import { METRICS } from '../metrics/config';
import type { MetricsConfig } from '../metrics/types';
import type { ProjectCondition, ProjectStatus } from '../pm/enums';
import { isLive } from '../pm/soft-delete';
import type { Executor } from '../pm/tx';
import { loadMembership } from './membership.query';
import { type ProjectListItem, type ProjectRow, toListItem } from './project.dto';
import { loadConditionInputs, planOf } from './project-condition.query';
import {
  afterProject,
  encodeProjectCursor,
  orderOf,
  type ProjectCursor,
  type ProjectSort,
  parseSortKey,
  SETTLED,
  sortKeySql,
} from './project-list.keyset';
import { listPlanOf, loadListPlans } from './project-plan-list.query';
import { loadTasks, projectColumns } from './project-rows.query';

export { PROJECT_SORTS, type ProjectSort } from './project-list.keyset';

/** Effective conditions the "needs attention" filter keeps: at risk, or late. */
export const ATTENTION_CONDITIONS: readonly ProjectCondition[] = ['at_risk', 'off_track'];

/**
 * Most projects the attention filter looks at. The condition is computed in code, so it needs every
 * `active` project the caller may see before it can page; the product plans for 200 (KB-11), this
 * only keeps one request from reading an unbounded table.
 */
export const ATTENTION_SCAN_LIMIT = 1000;

export type ListProjectsInput = {
  /** What the caller asked for; the real scope is never wider than the policy allows (M11). */
  scope: RequestedListScope;
  status?: ProjectStatus;
  /** Case-insensitive part of the name. */
  q?: string;
  sort?: ProjectSort;
  /** Only `active` projects whose effective condition is at risk or late; `total` counts those. */
  attention?: boolean;
  /** Give every item its phases and milestones (`plan`). */
  withPlan?: boolean;
  /** Leave out Selesai and Dibatalkan, for the Gantt view without a status filter (H-I4). */
  openOnly?: boolean;
  limit: number;
  /** Rows to skip (the legacy `page`); ignored when `after` is given. */
  offset?: number;
  /** Keyset: rows after this one, decoded by `decodeProjectCursor` for the same `sort`. */
  after?: ProjectCursor;
  /** Injected so "today" is testable; the handler passes `new Date()`. */
  now: Date;
  metrics?: MetricsConfig;
  /** Language of the condition reasons; Indonesian when absent. */
  locale?: Locale;
};

// Escape LIKE wildcards so a search for "100%" matches the text, not everything.
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

export type ProjectListResult = {
  items: ProjectListItem[];
  total: number;
  /** Cursor of the next page under the same filters and sort; null on the last page. */
  nextCursor: string | null;
};

type KeyedRow = ProjectRow & { sortKey: string };

/** Splits the selected key off a row, so the item never carries it. */
const rowOf = ({ sortKey: _k, ...row }: KeyedRow): ProjectRow => row;

function cursorAfter(sort: ProjectSort, row: KeyedRow | undefined, more: boolean): string | null {
  if (!more || !row) return null;
  return encodeProjectCursor({ sort, values: parseSortKey(row.sortKey), id: row.id });
}

/** List items for these rows: memberships, tasks and the condition inputs are one statement each. */
async function toItems(
  p: Principal,
  rows: readonly ProjectRow[],
  input: ListProjectsInput,
  exec: Executor,
): Promise<ProjectListItem[]> {
  const cfg = input.metrics ?? METRICS;
  const ids = rows.map((r) => r.id);
  const [memberships, tasks, plans] = await Promise.all([
    loadMembership(p.id, ids, exec),
    loadTasks(exec, ids),
    loadConditionInputs(ids, input.now, exec),
  ]);
  return rows.map((r) =>
    toListItem(
      r,
      tasks.get(r.id) ?? [],
      memberships.get(r.id) ?? null,
      input.now,
      cfg,
      planOf(plans, r.id),
      input.locale,
    ),
  );
}

/** Adds `plan` to each item of the page when the caller asked for it; otherwise the items pass through. */
async function withPlans(
  items: ProjectListItem[],
  input: ListProjectsInput,
  exec: Executor,
): Promise<ProjectListItem[]> {
  if (!input.withPlan) return items;
  const plans = await loadListPlans(
    items.map((i) => i.id),
    exec,
  );
  return items.map((i) => ({ ...i, plan: listPlanOf(plans, i.id) }));
}

/**
 * Live projects inside the caller's effective scope. Members only ever get their own projects:
 * `all` from them is quietly narrowed to `mine`. Shared by the list and its headline counts.
 */
export function visibleProjectsWhere(
  p: Principal,
  requested: RequestedListScope,
  exec: Executor = db,
): SQL | undefined {
  const scope = clampListScope(requested, projectListScope(p));
  return and(
    isLive(project),
    scope === 'mine'
      ? inArray(
          project.id,
          exec
            .select({ id: projectMember.projectId })
            .from(projectMember)
            .where(eq(projectMember.userId, p.id)),
        )
      : undefined,
  );
}

/**
 * Projects the caller may see, one page plus the total. Members only ever get their own projects:
 * `scope=all` from them is quietly narrowed to `mine`. Admin and Project Manager may read all.
 */
export async function listProjects(
  p: Principal,
  input: ListProjectsInput,
  exec: Executor = db,
): Promise<ProjectListResult> {
  const sort = input.sort ?? 'due';
  const empty: ProjectListResult = { items: [], total: 0, nextCursor: null };
  // Only an `active` project has a condition, so asking for attention in any other status is empty.
  if (input.attention && input.status && input.status !== 'active') return empty;
  const where = and(
    visibleProjectsWhere(p, input.scope, exec),
    input.attention ? eq(project.status, 'active') : undefined,
    input.status ? eq(project.status, input.status) : undefined,
    input.openOnly ? notInArray(project.status, [...SETTLED]) : undefined,
    input.q ? ilike(project.name, likePattern(input.q)) : undefined,
  );
  const after = input.after?.sort === sort ? afterProject(input.after) : undefined;
  const offset = after ? 0 : (input.offset ?? 0);
  const ordered = (extra: ReturnType<typeof and>) =>
    exec
      .select({ ...projectColumns, sortKey: sortKeySql(sort) })
      .from(project)
      .leftJoin(user, eq(user.id, project.leadId))
      .leftJoin(profile, eq(profile.userId, user.id))
      .where(and(where, extra))
      .orderBy(...orderOf(sort));

  if (input.attention) {
    // The condition is computed, not stored: work it out for every candidate, keep the ones that need
    // a look, and only then cut the page, so `total` and the pages agree.
    const rows = await ordered(undefined).limit(ATTENTION_SCAN_LIMIT);
    const candidates = await toItems(p, rows.map(rowOf), input, exec);
    const flagged = candidates.filter(
      (i) => i.condition && ATTENTION_CONDITIONS.includes(i.condition.level),
    );
    // With a cursor, one id-only statement says which candidates sort after it.
    const later = after
      ? new Set(
          (
            await exec
              .select({ id: project.id })
              .from(project)
              .where(and(where, after))
              .limit(ATTENTION_SCAN_LIMIT)
          ).map((r) => r.id),
        )
      : null;
    const rest = (later ? flagged.filter((i) => later.has(i.id)) : flagged).slice(offset);
    const page = rest.slice(0, input.limit);
    const keyOf = new Map(rows.map((r) => [r.id, r]));
    const last = page.at(-1);
    return {
      items: await withPlans(page, input, exec),
      total: flagged.length,
      nextCursor: cursorAfter(sort, last && keyOf.get(last.id), rest.length > input.limit),
    };
  }

  const [[totalRow], rows] = await Promise.all([
    exec.select({ n: count() }).from(project).where(where),
    ordered(after)
      .limit(input.limit + 1)
      .offset(Math.min(offset, Number.MAX_SAFE_INTEGER)),
  ]);
  const shown = rows.slice(0, input.limit);
  const items = await withPlans(await toItems(p, shown.map(rowOf), input, exec), input, exec);
  return {
    items,
    total: totalRow?.n ?? 0,
    nextCursor: cursorAfter(sort, shown.at(-1), rows.length > input.limit),
  };
}
