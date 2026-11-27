/** Automatic phase status end to end (H-B10): task writes move it and log it; a manager overrides and resets it. */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { and, asc, eq, like } from 'drizzle-orm';
import { db } from '../../server/db';
import { projectActivity, task } from '../../server/db/schema';
import { toPrincipal } from '../../server/project/membership.query';
import { updatePhase } from '../../server/project/project-phase.service';
import { loadPhases } from '../../server/project/project-plan.query';
import { loadListPlans } from '../../server/project/project-plan-list.query';
import type { TaskAuthor } from '../../server/task/task.service';
import { createTask, updateTask } from '../../server/task/task.service';
import { restoreTask, trashTask } from '../../server/task/task-trash.service';
import { applyTransition } from '../../server/task/task-workflow.service';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { seedPhases } from '../support/plan-api';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'phst' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const NOW = new Date('2026-10-07T03:00:00Z'); // test-only
const clock = { now: NOW, today: '2026-10-07' };
const author = (u: TestUser): TaskAuthor => ({
  principal: toPrincipal({ user: u, role: u.role }),
  name: u.name,
});

async function setup(tasks = 2) {
  const lead = await f.user({ role: 'project_manager' });
  const prj = await f.project({ lead });
  const [ph, other] = await seedPhases(prj.id, 2);
  if (!ph || !other) throw new Error('seed failed');
  const rows = await f.tasks(prj, tasks);
  for (const r of rows) await db.update(task).set({ phaseId: ph.id }).where(eq(task.id, r.id));
  return { lead, prj, ph, other, rows, a: author(lead) };
}
const shown = async (projectId: string, phaseId: string) =>
  (await loadPhases(db, projectId, phaseId))[0];
const phaseActs = async (projectId: string) =>
  (
    await db
      .select({ action: projectActivity.action, payload: projectActivity.payload })
      .from(projectActivity)
      .where(and(eq(projectActivity.projectId, projectId), like(projectActivity.action, 'phase.%')))
      .orderBy(asc(projectActivity.createdAt), asc(projectActivity.id))
  ).map((r) => [
    r.action,
    (r.payload as { status?: unknown; source?: unknown }).status,
    (r.payload as { source?: unknown }).source,
  ]);

describe('status follows the tasks', () => {
  it('goes Belum mulai → Berjalan → Selesai and back, each move logged once as automatic', async () => {
    const { prj, ph, rows, a } = await setup();
    const [t1, t2] = rows.map((r) => r.id);
    expect(await shown(prj.id, ph.id)).toMatchObject({
      status: 'not_started',
      statusSource: 'auto',
    });

    expect((await applyTransition(a, t1 ?? '', 'start', {}, clock)).ok).toBe(true);
    const running = await shown(prj.id, ph.id);
    expect(running).toMatchObject({ status: 'in_progress', statusSource: 'auto' });
    expect(running?.startedAt).not.toBeNull();

    await applyTransition(a, t1 ?? '', 'complete', {}, clock);
    expect((await shown(prj.id, ph.id))?.status).toBe('in_progress'); // t2 is still to do
    await applyTransition(a, t2 ?? '', 'complete', {}, clock);
    const done = await shown(prj.id, ph.id);
    expect(done).toMatchObject({ status: 'done', taskCount: 2, doneCount: 2 });
    expect(done?.finishedAt).not.toBeNull();

    await applyTransition(a, t2 ?? '', 'reopen', { reason: 'Masih ada yang kurang' }, clock);
    expect((await shown(prj.id, ph.id))?.status).toBe('in_progress');

    expect(await phaseActs(prj.id)).toEqual([
      ['phase.started', { from: 'not_started', to: 'in_progress' }, 'auto'],
      ['phase.finished', { from: 'in_progress', to: 'done' }, 'auto'],
      ['phase.updated', { from: 'done', to: 'in_progress' }, 'auto'],
    ]);
  });

  it('leaves canceled and trashed tasks out, and logs the moves a trash and a restore cause', async () => {
    const { prj, ph, rows, a } = await setup();
    const [t1, t2] = rows.map((r) => r.id);
    await applyTransition(a, t1 ?? '', 'complete', {}, clock);
    await applyTransition(a, t2 ?? '', 'cancel', { category: 'not_needed' }, clock);
    expect((await shown(prj.id, ph.id))?.status).toBe('done'); // the canceled one does not count
    await trashTask(a.principal, t1 ?? '', NOW);
    expect((await shown(prj.id, ph.id))?.status).toBe('not_started');
    await restoreTask(a.principal, t1 ?? '', NOW);
    expect((await shown(prj.id, ph.id))?.status).toBe('done');
    expect((await phaseActs(prj.id)).map((x) => x[0])).toEqual([
      'phase.started', // t1 done while t2 is still to do
      'phase.finished', // t2 canceled: every counted task is done
      'phase.updated', // t1 trashed: nothing counted is left
      'phase.finished', // t1 restored
    ]);
  });

  it('moves both phases when a task is created in one or moved between two', async () => {
    const { prj, ph, other, rows, a } = await setup(1);
    await applyTransition(a, rows[0]?.id ?? '', 'complete', {}, clock);
    expect((await shown(prj.id, ph.id))?.status).toBe('done');
    const made = await createTask(
      a,
      { projectId: prj.id, title: 'Satu lagi', phaseId: ph.id },
      clock,
    );
    expect(made.ok).toBe(true);
    expect((await shown(prj.id, ph.id))?.status).toBe('in_progress');
    await updateTask(a, rows[0]?.id ?? '', { phaseId: other.id }, clock);
    expect((await shown(prj.id, ph.id))?.status).toBe('not_started');
    expect((await shown(prj.id, other.id))?.status).toBe('done');
    // The two moves of one write share a timestamp, so they are compared without their order.
    const acts = (await phaseActs(prj.id)).map((x) => x[0]);
    expect(acts.slice(0, 2)).toEqual(['phase.finished', 'phase.updated']);
    expect(acts.slice(2).sort()).toEqual(['phase.finished', 'phase.updated']);
  });

  it('gives the project list (Gantt view) the same derived status', async () => {
    const { prj, ph, rows, a } = await setup(1);
    await applyTransition(a, rows[0]?.id ?? '', 'start', {}, clock);
    const plan = (await loadListPlans([prj.id])).get(prj.id);
    expect(plan?.phases.find((p) => p.id === ph.id)?.status).toBe('in_progress');
  });
});

describe('a manager overrides it', () => {
  it('pins a status by hand, logs it, ignores the tasks, then hands it back', async () => {
    const { prj, ph, rows, a, lead } = await setup();
    const p = toPrincipal({ user: lead, role: lead.role });
    const pinned = await updatePhase(p, prj.id, ph.id, { status: 'done' }, NOW);
    expect(pinned.ok && pinned.value).toMatchObject({ status: 'done', statusSource: 'manual' });
    expect(pinned.ok && pinned.value.finishedAt).toBe(NOW.toISOString());

    // A task move does not touch a pinned phase, and logs nothing for it.
    await applyTransition(a, rows[0]?.id ?? '', 'start', {}, clock);
    expect(await shown(prj.id, ph.id)).toMatchObject({ status: 'done', statusSource: 'manual' });

    const back = await updatePhase(p, prj.id, ph.id, { status: null }, NOW);
    expect(back.ok && back.value).toMatchObject({ status: 'in_progress', statusSource: 'auto' });
    expect(await phaseActs(prj.id)).toEqual([
      ['phase.finished', { from: 'not_started', to: 'done' }, 'manual'],
      ['phase.updated', { from: 'done', to: 'in_progress' }, 'auto'],
    ]);
  });

  it('changes nothing for the status the tasks already give, or for a reset of an automatic phase', async () => {
    const { prj, ph, lead } = await setup();
    const p = toPrincipal({ user: lead, role: lead.role });
    const same = await updatePhase(p, prj.id, ph.id, { status: 'not_started' }, NOW);
    expect(same.ok && same.value.statusSource).toBe('auto');
    const reset = await updatePhase(p, prj.id, ph.id, { status: null }, NOW);
    expect(reset.ok && reset.value.statusSource).toBe('auto');
    expect(await phaseActs(prj.id)).toEqual([]);
  });

  it('names the phase in a plain edit and keeps the status line separate', async () => {
    const { prj, ph, lead } = await setup();
    const p = toPrincipal({ user: lead, role: lead.role });
    await updatePhase(p, prj.id, ph.id, { name: 'Persiapan', status: 'in_progress' }, NOW);
    const rows = await db
      .select({ action: projectActivity.action, payload: projectActivity.payload })
      .from(projectActivity)
      .where(eq(projectActivity.projectId, prj.id));
    expect(rows.map((r) => r.action).sort()).toEqual(['phase.started', 'phase.updated']);
    for (const r of rows) expect((r.payload as { name: string }).name).toBe('Persiapan');
  });
});
