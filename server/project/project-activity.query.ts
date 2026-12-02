/**
 * Read side of the project activity feed (S5a-03): the latest changes for the Summary card and the
 * full history page (H-B12), newest first, paged by keyset, optionally narrowed to one kind. Since
 * H-I3 the history also reads the project's task events from `task_activity`: each source is one
 * statement cut to the page on its own, merged here on `(created_at, source, id)`. Anyone who may
 * see the project may read it; task rows also follow the task visibility rule (`visibleTo`).
 */
import { and, desc, eq, inArray, notInArray, type SQL } from 'drizzle-orm';
import type { Principal } from '../access/types';
import { db } from '../db';
import { profile, projectActivity, user } from '../db/schema';
import { DEFAULT_LOCALE, type Locale } from '../locale';
import type { Executor } from '../pm/tx';
import { displayNameSql } from '../profile/profile.name';
import {
  type ActivityCursor,
  afterCursor,
  atKeySql,
  decodeActivityCursor,
  encodeActivityCursor,
  mergeNewestFirst,
} from './project-activity.cursor';
import { type ActivityItemDto, mentionedUserIds, toActivityItem } from './project-activity.dto';
import { taskActivityBranch } from './project-activity.tasks.query';
import { canSeeProject } from './project-visible.query';

/** Rows per page when the caller does not ask; the Summary card shows about this many. */
export const ACTIVITY_LIMIT_DEFAULT = 20;

/**
 * Narrowings of the history: `members` is who joined, left, changed role or became the lead;
 * `project` is everything else of the project itself (details, status, deadline, condition, phases
 * and milestones); `tasks` is the task events of `task_activity` (H-I3); `all` is all three.
 * Without a kind the feed is the project log alone (`project` + `members`), as before H-I3, so the
 * Summary card and older clients read what they always did.
 */
export const ACTIVITY_KINDS = ['project', 'members', 'tasks', 'all'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** `project_activity.action` values about the people of the project. */
const MEMBER_ACTIONS = ['member_added', 'member_role_changed', 'member_removed', 'lead_changed'];

/** The `project_activity` rows of a kind; null when the kind reads none of them. */
const PROJECT_WHERE: Record<ActivityKind, SQL | null | undefined> = {
  members: inArray(projectActivity.action, MEMBER_ACTIONS),
  project: notInArray(projectActivity.action, MEMBER_ACTIONS),
  tasks: null,
  all: undefined,
};
const readsTasks = (kind: ActivityKind | undefined) => kind === 'tasks' || kind === 'all';

export type ActivityPage = { items: ActivityItemDto[]; nextCursor: string | null };
export type ActivityResult =
  | { ok: true; value: ActivityPage }
  | { ok: false; code: 'NOT_FOUND' | 'VALIDATION' };

type Merged = { key: Pick<ActivityCursor, 'at' | 'source'>; id: string; item: ActivityItemDto };

async function namesOf(exec: Executor, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await exec
    .select({ id: user.id, name: displayNameSql })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(inArray(user.id, ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** Up to `take` project-log rows of `kind` after `cursor`, sentences written (one name lookup). */
async function projectBranch(
  projectId: string,
  kind: ActivityKind | undefined,
  take: number,
  cursor: ActivityCursor | null,
  exec: Executor,
  locale: Locale = DEFAULT_LOCALE,
): Promise<Merged[]> {
  const where = kind ? PROJECT_WHERE[kind] : undefined;
  if (where === null) return [];
  const rows = await exec
    .select({
      id: projectActivity.id,
      action: projectActivity.action,
      payload: projectActivity.payload,
      actorId: projectActivity.actorId,
      actorName: projectActivity.actorName,
      createdAt: projectActivity.createdAt,
      at: atKeySql(projectActivity.createdAt),
    })
    .from(projectActivity)
    .where(
      and(
        eq(projectActivity.projectId, projectId),
        cursor
          ? afterCursor(cursor, 'p', projectActivity.createdAt, projectActivity.id)
          : undefined,
        where,
      ),
    )
    .orderBy(desc(projectActivity.createdAt), desc(projectActivity.id))
    .limit(take);
  const names = await namesOf(exec, [
    ...new Set(rows.flatMap((r) => mentionedUserIds(r.action, r.payload))),
  ]);
  return rows.map((r) => ({
    key: { at: r.at, source: 'p' },
    id: r.id,
    item: toActivityItem(r, names, locale),
  }));
}

/** One page of a project's activity; `NOT_FOUND` when the caller may not see the project. */
export async function listProjectActivity(
  p: Principal,
  projectId: string,
  page: { limit?: number; cursor?: string; kind?: ActivityKind; locale?: Locale },
  exec: Executor = db,
): Promise<ActivityResult> {
  const limit = page.limit ?? ACTIVITY_LIMIT_DEFAULT;
  const cursor = page.cursor ? decodeActivityCursor(page.cursor) : null;
  if (page.cursor && !cursor) return { ok: false, code: 'VALIDATION' };
  if (!(await canSeeProject(p, projectId, exec))) return { ok: false, code: 'NOT_FOUND' };

  // limit + 1 from each source: the merged extra row says whether another page exists.
  const take = limit + 1;
  const [own, tasks] = await Promise.all([
    projectBranch(projectId, page.kind, take, cursor, exec, page.locale),
    readsTasks(page.kind) ? taskActivityBranch(p, projectId, take, cursor, exec, page.locale) : [],
  ]);
  const merged = mergeNewestFirst(own, tasks, take);
  const shown = merged.slice(0, limit);
  const last = shown[shown.length - 1];
  return {
    ok: true,
    value: {
      items: shown.map((r) => r.item),
      nextCursor:
        merged.length > limit && last
          ? encodeActivityCursor({ at: last.key.at, source: last.key.source, id: last.id })
          : null,
    },
  };
}
