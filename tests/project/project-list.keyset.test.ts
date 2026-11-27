/** Project list keyset paging (H-I4): every sort walks each project once in the same order as one big page. */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { db } from '../../server/db';
import { project } from '../../server/db/schema';
import { encodeCursor } from '../../server/pm/keyset';
import { toPrincipal } from '../../server/project/membership.query';
import {
  type ListProjectsInput,
  listProjects,
  PROJECT_SORTS,
  type ProjectSort,
} from '../../server/project/project.query';
import { decodeProjectCursor } from '../../server/project/project-list.keyset';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'prjks' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const principal = (u: TestUser) => toPrincipal({ user: u, role: u.role });
const marker = () => `ks${crypto.randomUUID().slice(0, 8)}`;

/**
 * Ties on every key part: equal names (case apart), equal and missing due dates, settled projects,
 * and `updated_at` values that differ by microseconds or not at all.
 */
async function seed() {
  const mk = marker();
  const lead = await f.user({ role: 'project_manager' });
  const specs = [
    { name: 'Alpha', dueDate: '2026-11-01', status: 'active' },
    { name: 'alpha', dueDate: '2026-11-01', status: 'active' },
    { name: 'Beta', dueDate: null, status: 'active' },
    { name: 'beta', dueDate: null, status: 'draft' },
    { name: 'Gamma', dueDate: '2026-10-15', status: 'completed' },
    { name: 'Delta', dueDate: '2026-10-15', status: 'on_hold' },
    { name: 'Epsilon', dueDate: '2026-12-01', status: 'canceled' },
    { name: 'Zeta', dueDate: null, status: 'completed' },
    { name: 'Eta', dueDate: '2026-10-15', status: 'active' },
  ] as const;
  const made = [];
  for (const [i, s] of specs.entries()) {
    const prj = await f.project({
      lead,
      name: `${mk} ${s.name}`,
      dueDate: s.dueDate,
      status: s.status,
    });
    // Pairs share one instant; the rest are microseconds apart.
    await db
      .update(project)
      .set({
        updatedAt: sql`timestamptz '2031-01-01 10:00:00+00' + (${Math.floor(i / 2)} * interval '1 microsecond')`,
      })
      .where(eq(project.id, prj.id));
    made.push(prj);
  }
  return { mk, lead, made };
}

const base = (mk: string): Omit<ListProjectsInput, 'limit'> => ({
  scope: 'all',
  q: mk,
  now: ATLAS_NOW,
});

async function walk(u: TestUser, input: Omit<ListProjectsInput, 'limit'>, limit: number) {
  const seen: string[] = [];
  let after: ListProjectsInput['after'];
  for (let guard = 0; guard < 50; guard++) {
    const r = await listProjects(principal(u), { ...input, limit, after });
    expect(r.items.length).toBeLessThanOrEqual(limit);
    seen.push(...r.items.map((i) => i.id));
    if (!r.nextCursor) return { seen, total: r.total };
    const next = decodeProjectCursor(input.sort ?? 'due', r.nextCursor);
    if (!next) throw new Error('the list wrote a cursor it cannot read');
    after = next;
  }
  throw new Error('the list never ended');
}

describe('listProjects keyset', () => {
  it.each(PROJECT_SORTS.flatMap((s) => [1, 2, 4].map((n) => [s, n] as const)))(
    'sort %s, page size %i: each project once, in the one-page order',
    async (sort: ProjectSort, limit: number) => {
      const { mk, lead, made } = await seed();
      const whole = await listProjects(principal(lead), { ...base(mk), sort, limit: 100 });
      expect(whole.items).toHaveLength(made.length);
      expect(whole.nextCursor).toBeNull();
      const { seen, total } = await walk(lead, { ...base(mk), sort }, limit);
      expect(seen).toEqual(whole.items.map((i) => i.id));
      expect(total).toBe(made.length);
    },
  );

  it('keeps the old offset paging working', async () => {
    const { mk, lead } = await seed();
    const whole = await listProjects(principal(lead), { ...base(mk), sort: 'name', limit: 100 });
    const second = await listProjects(principal(lead), {
      ...base(mk),
      sort: 'name',
      limit: 3,
      offset: 3,
    });
    expect(second.items.map((i) => i.id)).toEqual(whole.items.slice(3, 6).map((i) => i.id));
    expect(second.nextCursor).not.toBeNull();
  });

  it('pages the attention filter by cursor with the same total', async () => {
    const mk = marker();
    const lead = await f.user({ role: 'project_manager' });
    for (let i = 0; i < 5; i++) {
      await f.project({ lead, name: `${mk} late ${i}`, dueDate: '2020-01-01' });
    }
    await f.project({ lead, name: `${mk} fine`, dueDate: '2099-01-01' });
    const input = { ...base(mk), sort: 'name' as const, attention: true };
    const whole = await listProjects(principal(lead), { ...input, limit: 100 });
    const { seen, total } = await walk(lead, input, 2);
    expect(total).toBe(whole.total);
    expect(seen).toEqual(whole.items.map((i) => i.id));
  });

  it('leaves out Selesai and Dibatalkan with openOnly, for the default Gantt', async () => {
    const { mk, lead } = await seed();
    const r = await listProjects(principal(lead), {
      ...base(mk),
      sort: 'due',
      openOnly: true,
      limit: 100,
    });
    expect(r.items.some((i) => i.status === 'completed' || i.status === 'canceled')).toBe(false);
    expect(r.total).toBe(6);
  });
});

describe('decodeProjectCursor', () => {
  it('refuses a cursor of another sort, a broken one and wrong value types', () => {
    const due = encodeCursor(JSON.stringify(['due', 0, '2026-10-15', 'alpha']), 'p1');
    expect(decodeProjectCursor('due', due)).toEqual({
      sort: 'due',
      values: [0, '2026-10-15', 'alpha'],
      id: 'p1',
    });
    expect(decodeProjectCursor('name', due)).toBeNull();
    expect(decodeProjectCursor('due', 'rusak')).toBeNull();
    expect(decodeProjectCursor('due', encodeCursor('bukan json', 'p1'))).toBeNull();
    for (const values of [
      ['x', '2026-10-15', 'a'],
      [0, '2026-02-30', 'a'],
      [0, null, 5],
      [null, null, 'a'],
    ]) {
      expect(
        decodeProjectCursor('due', encodeCursor(JSON.stringify(['due', ...values]), 'p')),
      ).toBeNull();
    }
    expect(
      decodeProjectCursor('due', encodeCursor(JSON.stringify(['due', 1, null, 'a']), 'p')),
    ).not.toBeNull();
    expect(
      decodeProjectCursor('recent', encodeCursor(JSON.stringify(['recent', 'kemarin']), 'p')),
    ).toBeNull();
  });
});
