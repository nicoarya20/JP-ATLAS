/**
 * H-I7 (QC-10, strong version): the Team load also counts open tasks a person created that nobody
 * works on yet, apart from "tugas aktif", in the same aggregate and under the same D10 scope.
 */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { toPrincipal } from '../../server/project/membership.query';
import { ATLAS_REFERENCE_DATE } from '../../server/seed/atlas.data';
import type { GetPersonResult, ListTeamResult, Refused } from '../../server/team/team.dto';
import { isRefused } from '../../server/team/team.dto';
import { getPerson } from '../../server/team/team.person.query';
import { listTeam } from '../../server/team/team.query';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { countQueries } from '../support/query-count';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'teamcu' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const NOW = ATLAS_NOW;
const TODAY = ATLAS_REFERENCE_DATE;
const principal = (u: TestUser) => toPrincipal({ user: u, role: u.role });
const marker = () => `m${crypto.randomUUID().slice(0, 8)}`;

function ok<T extends ListTeamResult | GetPersonResult>(r: T): Exclude<T, Refused> {
  if (isRefused(r)) throw new Error(`refused with ${r.code}`);
  return r as Exclude<T, Refused>;
}
const loadOf = async (viewer: TestUser, q: string, who: TestUser) =>
  ok(await listTeam(principal(viewer), { q, limit: 100 }, NOW)).people.find((x) => x.id === who.id)
    ?.load;

/**
 * `mate` works on 1 task in A and created 2 unassigned open tasks in A and 1 in B; a done and a
 * trashed unassigned task, and a task they created for someone else, never count as theirs.
 */
async function world() {
  const mk = marker();
  const bossA = await f.user({ role: 'project_manager', name: `${mk} BossA` });
  const bossB = await f.user({ role: 'project_manager', name: `${mk} BossB` });
  const mate = await f.user({ name: `${mk} Mate` });
  const other = await f.user({ name: `${mk} Other` });
  const a = await f.project({
    lead: bossA,
    members: [
      [mate, 'member'],
      [other, 'member'],
    ],
    name: `${mk} A`,
  });
  const b = await f.project({ lead: bossB, members: [[mate, 'member']], name: `${mk} B` });
  await f.task({ project: a, assignee: mate, creator: bossA, status: 'todo', due: TODAY });
  await f.task({ project: a, creator: mate, status: 'todo', due: '2026-10-01' });
  await f.task({ project: a, creator: mate, status: 'in_progress' });
  await f.task({ project: b, creator: mate, status: 'todo' });
  await f.task({ project: a, creator: mate, status: 'done' });
  await f.task({ project: a, creator: mate, status: 'todo', deletedAt: new Date() });
  await f.task({ project: a, creator: mate, assignee: other, status: 'todo' });
  return { mk, bossA, bossB, mate, other, a, b };
}

describe('Team load: created, not yet assigned (H-I7)', () => {
  it('shows a person their own count across every project, never inside "active"', async () => {
    const { mk, mate } = await world();
    expect(await loadOf(mate, mk, mate)).toEqual({ active: 1, overdue: 0, createdUnassigned: 3 });
  });

  it('gives a manager only the projects they manage', async () => {
    const { mk, bossA, bossB, mate } = await world();
    expect(await loadOf(bossA, mk, mate)).toEqual({ active: 1, overdue: 0, createdUnassigned: 2 });
    // B's manager counts only B: the assigned task in A is acknowledged as "elsewhere", not counted.
    expect(await loadOf(bossB, mk, mate)).toEqual({
      active: 0,
      overdue: 0,
      alsoElsewhere: true,
      createdUnassigned: 1,
    });
  });

  it('leaves the key out when there are none, and out of the response for a plain colleague', async () => {
    const { mk, bossA, mate, other } = await world();
    expect(await loadOf(bossA, mk, other)).toEqual({ active: 1, overdue: 0 });
    const r = ok(await listTeam(principal(other), { q: mk, limit: 100 }, NOW));
    const row = r.people.find((x) => x.id === mate.id);
    expect(row?.load).toBeUndefined();
    expect(JSON.stringify(row)).not.toContain('createdUnassigned');
  });

  it('adds no statement to the list', async () => {
    const { mk, bossA } = await world();
    const before = countQueries();
    await listTeam(principal(bossA), { q: mk, limit: 100 }, NOW, before.exec);
    const extra = await f.user({ name: `${mk} Extra` });
    const proj = await f.project({ lead: bossA, members: [[extra, 'member']], name: `${mk} C` });
    for (let i = 0; i < 5; i++) await f.task({ project: proj, creator: extra });
    const after = countQueries();
    await listTeam(principal(bossA), { q: mk, limit: 100 }, NOW, after.exec);
    expect(after.queries.length).toBe(before.queries.length);
  });

  it('shows the count on the person page in the same scope, without listing those tasks', async () => {
    const { bossA, mate } = await world();
    const r = ok(await getPerson(principal(bossA), mate.id, NOW));
    expect(r.load).toEqual({ active: 1, overdue: 0, createdUnassigned: 2 });
    expect(r.tasks).toHaveLength(1);
    const own = ok(await getPerson(principal(mate), mate.id, NOW));
    expect(own.load?.createdUnassigned).toBe(3);
  });
});
