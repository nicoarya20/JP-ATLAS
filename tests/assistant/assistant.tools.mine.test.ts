import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { Principal } from '../../server/access/types';
import { runAssistantTools } from '../../server/assistant/assistant.tools';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

// "My tasks" for the assistant: the `mine` marker per row, the project filter and the week range.
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'astmine' });
afterAll(() => cleaner.flushAll());

const principal = (u: TestUser): Principal => ({ id: u.id, appRole: u.role, impersonating: false });

// Friday 2026-12-04 10:00 WIB; Sunday is the 6th, the 7th is next week.
const FRIDAY = new Date('2026-12-04T03:00:00Z'); // test-only
const SUNDAY = new Date('2026-12-06T03:00:00Z'); // test-only
const SATURDAY = new Date('2026-12-05T03:00:00Z'); // test-only
const DAY = { fri: '2026-12-04', sat: '2026-12-05', sun: '2026-12-06', mon: '2026-12-07' };

let me: TestUser;
let other: TestUser;
let outsider: TestUser;
let project: TestProject;
let hidden: TestProject;
const titles = {
  assigned: 'astmine-assigned', // test-only
  unassigned: 'astmine-created-unassigned', // test-only
  notMine: 'astmine-other-assignee', // test-only
};

beforeAll(async () => {
  await cleaner.shared(async () => {
    me = await f.user({ role: 'member' });
    other = await f.user({ role: 'member' });
    outsider = await f.user({ role: 'member' });
    project = await f.project({ lead: me, members: [[other, 'member']] });
    hidden = await f.project({ lead: other });
    await f.task({ project, creator: other, assignee: me, title: titles.assigned });
    await f.task({ project, creator: me, assignee: null, title: titles.unassigned });
    await f.task({ project, creator: me, assignee: other, title: titles.notMine });
    await f.task({ project: hidden, creator: other, assignee: other, title: 'astmine-hidden' });
    for (const [key, due] of Object.entries(DAY)) {
      await f.task({ project, creator: me, assignee: me, title: `astmine-due-${key}`, due });
    }
  });
});

const mine = (u: TestUser, args: Record<string, unknown>, at = FRIDAY) =>
  runAssistantTools(principal(u), [{ name: 'my_tasks', args }], at);
const titlesOf = (run: Awaited<ReturnType<typeof mine>>) =>
  (run.sets[0]?.rows ?? []).map((r) => String(r.title)).sort();

describe('my_tasks mine marker', () => {
  it('tells why a row is mine and explains the field in a header note', async () => {
    const run = await mine(me, {});
    const rows = run.sets[0]?.rows ?? [];
    expect(rows.find((r) => r.title === titles.assigned)?.mine).toBe('assigned');
    const created = rows.find((r) => r.title === titles.unassigned);
    expect(created?.mine).toBe('created_unassigned');
    expect(created?.assignee).toBeNull();
    expect(rows.some((r) => r.title === titles.notMine)).toBe(false);
    expect(run.sets[0]?.note).toContain('created_unassigned');
    expect(run.sets[0]?.note).toContain('assigned');
  });

  it('adds no mine field or note to a search over all tasks', async () => {
    const run = await runAssistantTools(
      principal(me),
      [{ name: 'search_tasks', args: { q: titles.notMine } }],
      FRIDAY,
    );
    expect(run.sets[0]?.rows[0]).not.toHaveProperty('mine');
    expect(run.sets[0]?.note).toBeUndefined();
  });
});

describe('task tools project facts', () => {
  it('adds one project fact per distinct project of the rows, for my_tasks and search_tasks', async () => {
    const run = await mine(me, {});
    const projects = run.facts.filter((x) => x.kind === 'project');
    expect(projects).toEqual([{ kind: 'project', id: project.id, label: project.name }]);
    const found = await runAssistantTools(
      principal(me),
      [{ name: 'search_tasks', args: { q: titles.notMine } }],
      FRIDAY,
    );
    expect(found.facts.filter((x) => x.kind === 'project').map((x) => x.id)).toEqual([project.id]);
  });
});

describe('task tools facts of an actor without access', () => {
  it('gives no project or task fact of a project the actor cannot see', async () => {
    const run = await mine(me, { projectId: hidden.id });
    expect(run.facts).toEqual([]);
    const found = await runAssistantTools(
      principal(outsider),
      [{ name: 'search_tasks', args: { q: titles.assigned } }],
      FRIDAY,
    );
    expect(found.facts).toEqual([]);
  });
});

describe('my_tasks projectId', () => {
  it('limits the rows to that project', async () => {
    const run = await mine(me, { projectId: project.id });
    expect(titlesOf(run)).toContain(titles.assigned);
    expect(run.sets[0]?.rows.every((r) => r.projectId === project.id)).toBe(true);
  });

  it('returns nothing for a project the actor cannot see, even by its id', async () => {
    const own = await mine(outsider, { projectId: project.id });
    expect(own.errors).toEqual([]);
    expect(own.sets[0]?.rows).toEqual([]);
    expect(own.facts).toEqual([]);
    const other = await mine(me, { projectId: hidden.id });
    expect(other.sets[0]?.rows).toEqual([]);
  });
});

describe('my_tasks due week', () => {
  const week = (at: Date) => mine(me, { due: 'week' }, at).then((r) => titlesOf(r));

  it('on a Friday covers today, tomorrow and the rest up to Sunday, not next Monday', async () => {
    expect(await week(FRIDAY)).toEqual(['astmine-due-fri', 'astmine-due-sat', 'astmine-due-sun']);
  });

  it('on a Saturday covers today and Sunday', async () => {
    expect(await week(SATURDAY)).toEqual(['astmine-due-sat', 'astmine-due-sun']);
  });

  it('on a Sunday covers only today, because tomorrow is next week', async () => {
    expect(await week(SUNDAY)).toEqual(['astmine-due-sun']);
  });

  it('keeps the shared week group unchanged: the Tugas page still reads it from the day after tomorrow', async () => {
    const { scheduleBounds } = await import('../../server/metrics/schedule');
    expect(scheduleBounds(DAY.fri)).toMatchObject({ tomorrow: DAY.sat, weekEnd: DAY.sun });
  });
});
