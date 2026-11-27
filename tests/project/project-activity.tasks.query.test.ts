/** Project activity feed with task events (H-I3): keyset paging across both sources, the Tugas kind, privacy. */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { db } from '../../server/db';
import { encodeCursor } from '../../server/pm/keyset';
import { toPrincipal } from '../../server/project/membership.query';
import {
  type ActivityKind,
  listProjectActivity,
} from '../../server/project/project-activity.query';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'actt' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const principal = (u: TestUser) => toPrincipal({ user: u, role: u.role });
const BASE = "timestamptz '2031-03-01 09:00:00.000100+00'"; // test-only

async function setup() {
  const lead = await f.user({ role: 'project_manager' });
  const member = await f.user();
  const outsider = await f.user();
  const prj = await f.project({ lead, members: [[member, 'member']] });
  const tsk = await f.task({ project: prj, creator: lead, title: 'Pasang keramik' });
  return { lead, member, outsider, prj, tsk };
}

/** `n` rows in each log; row i of both sits at the same instant (i / 2 microseconds apart in pairs). */
async function seedBoth(prjId: string, taskId: string, actor: TestUser, n: number) {
  for (let i = 0; i < n; i++) {
    const at = sql.raw(`${BASE} + (${Math.floor(i / 2)} * interval '1 microsecond')`);
    const tag = String(i).padStart(2, '0');
    await db.execute(sql`
      insert into project_activity (id, project_id, actor_id, actor_name, action, payload, created_at)
      values (${`${prjId}-p${tag}`}, ${prjId}, ${actor.id}, ${actor.name}, 'updated', '{}'::jsonb, ${at})`);
    await db.execute(sql`
      insert into task_activity (id, task_id, actor_id, actor_name, action, payload, created_at)
      values (${`${taskId}-t${tag}`}, ${taskId}, ${actor.id}, ${actor.name}, 'started', '{}'::jsonb, ${at})`);
  }
}

async function walk(u: TestUser, projectId: string, kind: ActivityKind | undefined, limit: number) {
  const seen: string[] = [];
  let cursor: string | undefined;
  for (let guard = 0; guard < 200; guard++) {
    const r = await listProjectActivity(principal(u), projectId, { limit, cursor, kind });
    if (!r.ok) throw new Error(`activity failed: ${r.code}`);
    expect(r.value.items.length).toBeLessThanOrEqual(limit);
    seen.push(...r.value.items.map((i) => `${i.source}:${i.id}`));
    if (!r.value.nextCursor) return seen;
    cursor = r.value.nextCursor;
  }
  throw new Error('the feed never ended');
}

const ROWS = 11;

describe('listProjectActivity with task events', () => {
  it.each([1, 2, 3, 5, 7])(
    'walks both sources exactly once, newest first, at page size %i',
    async (limit) => {
      const { lead, prj, tsk } = await setup();
      await seedBoth(prj.id, tsk.id, lead, ROWS);
      const seen = (await walk(lead, prj.id, 'all', limit)).filter(
        (k) => k.includes(`${prj.id}-p`) || k.includes(`${tsk.id}-t`),
      );
      expect(seen).toHaveLength(ROWS * 2);
      expect(new Set(seen).size).toBe(ROWS * 2);
      // Same instant: task rows before project rows; inside one source the larger id first.
      const expected: string[] = [];
      for (let pair = Math.floor((ROWS - 1) / 2); pair >= 0; pair--) {
        const ids = [pair * 2 + 1, pair * 2].filter((i) => i < ROWS);
        const tag = (i: number) => String(i).padStart(2, '0');
        for (const i of ids) expected.push(`task:${tsk.id}-t${tag(i)}`);
        for (const i of ids) expected.push(`project:${prj.id}-p${tag(i)}`);
      }
      expect(seen).toEqual(expected);
    },
  );

  it('reads only task events under Tugas, and none without a kind (the project log, as before)', async () => {
    const { lead, prj, tsk } = await setup();
    await seedBoth(prj.id, tsk.id, lead, 4);
    const tasks = await walk(lead, prj.id, 'tasks', 3);
    expect(tasks.length).toBeGreaterThanOrEqual(4);
    expect(tasks.every((k) => k.startsWith('task:'))).toBe(true);
    const plain = await walk(lead, prj.id, undefined, 3);
    expect(plain.some((k) => k.startsWith('task:'))).toBe(false);
    for (const kind of ['project', 'members'] as const) {
      expect((await walk(lead, prj.id, kind, 3)).some((k) => k.startsWith('task:'))).toBe(false);
    }
  });

  it('writes the task sentence with its title and number, never the payload', async () => {
    const { lead, prj, tsk } = await setup();
    await db.execute(sql`
      insert into task_activity (id, task_id, actor_id, actor_name, action, payload) values
        (${`${tsk.id}-c1`}, ${tsk.id}, ${lead.id}, ${lead.name}, 'completed',
          ${JSON.stringify({ body: 'RAHASIA komentar' })}::jsonb),
        (${`${tsk.id}-c2`}, ${tsk.id}, ${lead.id}, ${lead.name}, 'comment.delete',
          ${JSON.stringify({ commentId: 'k1' })}::jsonb)`);
    const r = await listProjectActivity(principal(lead), prj.id, { kind: 'tasks', limit: 50 });
    if (!r.ok) throw new Error(r.code);
    const done = r.value.items.find((i) => i.id === `${tsk.id}-c1`);
    expect(done).toMatchObject({
      source: 'task',
      action: 'completed',
      text: `${lead.name} menyelesaikan "Pasang keramik"`,
      taskNumber: tsk.number,
    });
    expect(JSON.stringify(r.value)).not.toContain('RAHASIA');
    // Removing a comment is bookkeeping, as on Beranda.
    expect(r.value.items.some((i) => i.id === `${tsk.id}-c2`)).toBe(false);
  });

  it('leaves out the history of a task in the Trash', async () => {
    const { lead, prj } = await setup();
    const gone = await f.task({ project: prj, creator: lead, deletedAt: new Date() });
    await db.execute(sql`
      insert into task_activity (id, task_id, actor_id, actor_name, action)
      values (${`${gone.id}-x`}, ${gone.id}, ${lead.id}, ${lead.name}, 'created')`);
    const seen = await walk(lead, prj.id, 'tasks', 10);
    expect(seen).not.toContain(`task:${gone.id}-x`);
  });

  it('lets a member and a non-member PM read task events, and hides the feed from an outsider', async () => {
    const { lead, member, outsider, prj, tsk } = await setup();
    await seedBoth(prj.id, tsk.id, lead, 1);
    const pm = await f.user({ role: 'project_manager' });
    for (const u of [member, pm]) {
      expect(await walk(u, prj.id, 'tasks', 10)).toContain(`task:${tsk.id}-t00`);
    }
    expect(await listProjectActivity(principal(outsider), prj.id, { kind: 'tasks' })).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
  });

  it('still reads a cursor written before task events joined the feed', async () => {
    const { lead, prj, tsk } = await setup();
    await seedBoth(prj.id, tsk.id, lead, 4);
    // Old cursor: the plain id of project row p01 and its Postgres text timestamp.
    const [row] = (await db.execute(
      sql`select created_at::text as at from project_activity where id = ${`${prj.id}-p01`}`,
    )) as unknown as { at: string }[];
    const legacy = encodeCursor(row?.at ?? '', `${prj.id}-p01`);
    const r = await listProjectActivity(principal(lead), prj.id, { cursor: legacy, limit: 50 });
    if (!r.ok) throw new Error(r.code);
    expect(r.value.items.map((i) => i.id)).toEqual([`${prj.id}-p00`]);
  });

  it('answers VALIDATION for a two-source cursor whose time is not a timestamp', async () => {
    const { lead, prj } = await setup();
    const cursor = encodeCursor('kemarin', 't:abc');
    expect(await listProjectActivity(principal(lead), prj.id, { cursor, kind: 'all' })).toEqual({
      ok: false,
      code: 'VALIDATION',
    });
  });
});
