/** Task endpoints speak the caller's language: Indonesian by default, English with `mk-locale=en`. */
import { afterAll, beforeEach, describe, expect, it } from 'bun:test';
import { LOCALE_COOKIE } from '../../server/locale';
import { call, expectApiError, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'tski18n' });

beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterAll(() => cleaner.flushAll());

const EN = { cookie: `${LOCALE_COOKIE}=en` };

describe('task endpoint refusals', () => {
  it('asks for a project in Indonesian by default and in English on request', async () => {
    const me = await f.user();
    auth.as(me);
    const id = await call('GET', '/app/tasks?scope=project');
    expectApiError(id, 422, 'VALIDATION');
    expect(id.body.error).toBe('Pilih proyeknya dulu.');
    const en = await call('GET', '/app/tasks?scope=project', undefined, EN);
    expect(en.body.error).toBe('Select a project first.');
    const groups = await call(
      'GET',
      '/app/tasks/groups?scope=project&groups=overdue',
      undefined,
      EN,
    );
    expect(groups.body.error).toBe('Select a project first.');
  });

  it('explains a bad list cursor in English', async () => {
    const me = await f.user();
    auth.as(me);
    const res = await call('GET', '/app/tasks?cursor=junk', undefined, EN);
    expectApiError(res, 400, 'BAD_CURSOR');
    expect(res.body.error).toContain('Reload the list from the start');
  });

  it('refuses an empty "Tulis saja" story in both languages', async () => {
    const lead = await f.user({ role: 'project_manager' });
    const proj = await f.project({ lead });
    auth.as(lead);
    const body = { projectId: proj.id, text: '   ' };
    const id = await call('POST', '/app/tasks/draft', body);
    expect(id.body.error).toBe('Tulis dulu ceritanya, baru bisa disusun.');
    const en = await call('POST', '/app/tasks/draft', body, EN);
    expect(en.body.error).toBe('Write your story first, then draft tasks from it.');
  });

  it('writes the "Minta bantuan" comment in the caller language', async () => {
    const lead = await f.user({ role: 'project_manager' });
    const worker = await f.user();
    const proj = await f.project({ lead, members: [[worker, 'member']] });
    const t = await f.task({ project: proj, creator: lead, assignee: worker, due: '2026-11-20' }); // test-only
    auth.as(worker);
    const res = await call('POST', `/app/tasks/${t.number}/overdue/help`, undefined, EN);
    expect(res.status).toBe(201);
    expect(res.body.comment.body).toBe(
      "I need help with this task. It was due on 20 November 2026, that date has passed, and it isn't done yet.",
    );
  });
});
