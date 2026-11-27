/**
 * Kind of a task in the list (audit P-03): `listTasks` carries `kind` from the same page query
 * (one join, not one lookup per row), in the one shape the detail returns.
 */
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { Principal } from '../../server/access/types';
import { db } from '../../server/db';
import { taskKind } from '../../server/db/schema';
import type { ListTasksResult } from '../../server/task/task.dto';
import { listTasks } from '../../server/task/task.query';
import { getTaskDetail } from '../../server/task/task-detail.query';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { countQueries } from '../support/query-count';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'tkind' });
afterAll(() => cleaner.flushAll());

const principal = (u: TestUser): Principal => ({ id: u.id, appRole: u.role, impersonating: false });
const clock = { now: ATLAS_NOW, today: '2026-10-07' }; // test-only

function good(res: ListTasksResult) {
  if (!res.ok) throw new Error(`list refused with ${res.code}`);
  return res;
}

// Enough rows that a per-row kind lookup would show up in the query count.
const PAGE_ROWS = 12;

let lead: TestUser;
let project: TestProject;
let work: string;
let issue: string;

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    project = await f.project({ lead });
    const a = await f.task({ project, creator: lead, assignee: lead, kind: 'task' });
    const b = await f.task({ project, creator: lead, assignee: lead, kind: 'issue' });
    [work, issue] = [a.id, b.id];
  });
});

const kindName = async (id: string) => {
  const [row] = await db.select({ name: taskKind.name }).from(taskKind).where(eq(taskKind.id, id));
  if (!row) throw new Error(`kind ${id} not found`);
  return row.name;
};

describe('kind in the task list', () => {
  it('names the kind of each task', async () => {
    const res = good(
      await listTasks(principal(lead), { scope: 'project', projectId: project.id }, clock),
    );
    const kindOf = new Map(res.items.map((i) => [i.id, i.kind]));
    expect(kindOf.get(work)).toEqual({
      id: project.kinds.task,
      name: await kindName(project.kinds.task),
      baseKind: 'task',
    });
    expect(kindOf.get(issue)?.baseKind).toBe('issue');
    expect(kindOf.get(issue)?.id).toBe(project.kinds.issue);
  });

  it('sends the same shape as the detail of the same task', async () => {
    const res = good(
      await listTasks(principal(lead), { scope: 'project', projectId: project.id }, clock),
    );
    const detail = await getTaskDetail(principal(lead), issue, clock);
    if (!detail.ok) throw new Error('detail refused with NOT_FOUND');
    expect(res.items.find((i) => i.id === issue)?.kind).toEqual(detail.task.kind);
  });

  it('reads the kinds of a whole page without one query per row', async () => {
    const other = await f.project({ lead });
    await f.tasks(other, PAGE_ROWS, (i) => ({
      creator: lead,
      assignee: lead,
      kind: i % 2 ? 'issue' : 'task',
    }));
    const count = async (limit: number) => {
      const { exec, queries } = countQueries();
      const res = good(
        await listTasks(
          principal(lead),
          { scope: 'project', projectId: other.id, limit },
          clock,
          exec,
        ),
      );
      expect(res.items.every((i) => i.kind.name.length > 0)).toBe(true);
      return { rows: res.items.length, queries: queries.length };
    };
    const one = await count(1);
    const page = await count(PAGE_ROWS);
    expect(one.rows).toBe(1);
    expect(page.rows).toBe(PAGE_ROWS);
    expect(page.queries).toBe(one.queries);
  });
});
