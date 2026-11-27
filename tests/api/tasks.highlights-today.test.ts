/**
 * H-B6: the "Tugas yang perlu perhatian" card reads due-today tasks through
 * `GET /app/tasks?scope=project&due=today` — the server's calendar decides "today", not the browser.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { addDays } from '../../server/ai/task-draft.dates';
import { requestClock } from '../../server/task/task.clock';
import { call } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'hltoday' });
afterAll(() => cleaner.flushAll());
beforeEach(() => auth.as(null));

let lead: TestUser;
let project: TestProject;
const ids: Record<string, string> = {};
beforeAll(async () => {
  lead = await f.user({ role: 'project_manager' });
  project = await f.project({ lead, name: 'hltoday Dapur' });
  const today = requestClock().today;
  const make = async (key: string, over: Parameters<typeof f.task>[0]) => {
    ids[key] = (await f.task(over)).id;
  };
  await make('today', { project, title: 'Hari ini', due: today });
  await make('todayDone', { project, title: 'Selesai', due: today, status: 'done' });
  await make('overdue', { project, title: 'Terlambat', due: addDays(today, -1) });
  await make('tomorrow', { project, title: 'Besok', due: addDays(today, 1) });
  await make('none', { project, title: 'Tanpa tenggat', due: null });
});

describe('GET /app/tasks?due=today in one project', () => {
  it('returns only the open tasks due on the server today', async () => {
    auth.as(lead);
    const qs = new URLSearchParams({
      scope: 'project',
      projectId: project.id,
      due: 'today',
      sort: 'priority',
      limit: '5',
    });
    for (const s of ['todo', 'in_progress', 'in_review']) qs.append('status', s);
    const res = await call('GET', `/app/tasks?${qs}`);
    expect(res.status).toBe(200);
    expect(res.body.items.map((t: { id: string }) => t.id)).toEqual([ids.today]);
  });
});
