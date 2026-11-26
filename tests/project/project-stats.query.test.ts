/** Headline counts above the project list: per status, attention, scope clamping, constant statements. */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { toPrincipal } from '../../server/project/membership.query';
import { projectStats } from '../../server/project/project-stats.query';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { countQueries } from '../support/query-count';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'prjstat' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const principal = (u: TestUser) => toPrincipal({ user: u, role: u.role });
const LONG_AGO = '2020-01-01'; // test-only: an active project due then is late (needs attention)
// One grouped count plus the attention scan (its own constant budget, see project-list.query.test.ts).
const STATS_MAX = 6;

/** `me` belongs to two late active projects, one healthy active, one done and one draft. */
async function seed() {
  const lead = await f.user({ role: 'project_manager' });
  const me = await f.user();
  const mine = [[me, 'member']] as const;
  await Promise.all([
    f.project({ lead, members: mine, dueDate: LONG_AGO }),
    f.project({ lead, members: mine, dueDate: LONG_AGO }),
    f.project({ lead, members: mine }),
    f.project({ lead, members: mine, status: 'completed' }),
    f.project({ lead, members: mine, status: 'draft' }),
  ]);
  // Someone else's project: never counted for `me`, whatever scope `me` asks for.
  await f.project({ lead, status: 'completed' });
  return { me, lead };
}

describe('projectStats', () => {
  it('counts the caller visible projects per status and the ones needing attention', async () => {
    const { me } = await seed();
    const stats = await projectStats(principal(me), 'mine', ATLAS_NOW);
    expect(stats).toEqual({ total: 5, active: 3, completed: 1, attention: 2 });
  });

  it('narrows a Member asking for all back to their own projects', async () => {
    const { me } = await seed();
    const all = await projectStats(principal(me), 'all', ATLAS_NOW);
    expect(all.total).toBe(5);
    expect(all.completed).toBe(1);
  });

  it('answers zeros for someone with no projects', async () => {
    const loner = await f.user();
    expect(await projectStats(principal(loner), 'mine', ATLAS_NOW)).toEqual({
      total: 0,
      active: 0,
      completed: 0,
      attention: 0,
    });
  });

  it('uses a constant number of statements', async () => {
    const { me } = await seed();
    const { exec, queries } = countQueries();
    await projectStats(principal(me), 'mine', ATLAS_NOW, exec);
    expect(queries.length).toBeGreaterThan(0);
    expect(queries.length).toBeLessThanOrEqual(STATS_MAX);
  });
});
