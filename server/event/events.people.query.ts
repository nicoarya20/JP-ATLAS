/**
 * Guest candidates of the event form (`GET /api/app/events/people`, HUTANG H-D3h). The rule is the
 * Team list's own (`teamContext` + `peopleVisibleTo`): a Member finds the people they share a
 * project with, an Admin anyone active, and `projectId` narrows to that project's people. The old
 * route borrowed the "add member" picker, which refused every Member without `projectId` and, with
 * one, listed exactly the people who are *not* in the project — the opposite of a guest list.
 */
import { and, asc, eq, ilike, ne } from 'drizzle-orm';
import type { Principal } from '../access/types';
import { db } from '../db';
import { profile, user } from '../db/schema';
import type { Executor } from '../pm/tx';
import { displayNameSql } from '../profile/profile.name';
import { accountActive, likeText } from '../team/account-active';
import { peopleVisibleTo, teamContext } from '../team/team.sql';

/** Rows one search returns; the form shows a short list, not a directory (web `GUEST_SEARCH_LIMIT`). */
export const EVENT_GUEST_LIMIT = 20;

export type EventGuestCandidate = {
  id: string;
  name: string;
  jobTitle: string | null;
  image: string | null;
};

export type EventGuestResult =
  | { ok: true; items: EventGuestCandidate[] }
  | { ok: false; code: 'NOT_FOUND' };

/** People `p` may invite, A–Z, without `p` (the creator is always added as a guest by the server). */
export async function eventGuestCandidates(
  p: Principal,
  input: { q?: string; projectId?: string },
  exec: Executor = db,
): Promise<EventGuestResult> {
  const ctx = await teamContext(p, input.projectId, exec);
  // Same answer for a missing, trashed or foreign project: hidden looks missing (D8).
  if (input.projectId && ctx.visibleProjects === 0) return { ok: false, code: 'NOT_FOUND' };
  const q = input.q?.trim();
  const items = await exec
    .select({ id: user.id, name: displayNameSql, jobTitle: profile.jobTitle, image: user.image })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(
      and(
        accountActive,
        ne(user.id, p.id),
        peopleVisibleTo(p, ctx, input.projectId),
        q ? ilike(displayNameSql, likeText(q)) : undefined,
      ),
    )
    .orderBy(asc(displayNameSql), asc(user.id))
    .limit(EVENT_GUEST_LIMIT);
  return { ok: true, items };
}
