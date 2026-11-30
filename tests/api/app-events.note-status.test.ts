/**
 * `PUT /app/events/:id/note` once meeting outcomes exist (Putaran 1): a client cannot send
 * `waiting_confirm` (the server sets it), and "Tandai final" on a project event is refused because
 * there only "Hasil rapat" finalizes the minutes. A personal event keeps "Tandai final".
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { CONFIRM_VIA_OUTCOMES } from '../../server/event/events.note-status';
import { createEventFactory } from '../event/factory.event';
import { call, expectApiError, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evnst' });
const events = createEventFactory({ tag: 'evnst-t', now: () => new Date() });

beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterEach(() => events.flush());
afterAll(async () => {
  await events.flush();
  await cleaner.flushAll();
});

const BASE = '/app/events';

let lead: TestUser;
let host: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'project_manager' });
    host = await f.user();
    project = await f.project({ lead, members: [[host, 'member']] });
  });
});

describe('PUT /app/events/:id/note status', () => {
  it('answers 422 when a client sends waiting_confirm', async () => {
    const e = await events.event({ creator: host, project });
    auth.as(host);
    const res = await call('PUT', `${BASE}/${e.id}/note`, {
      body: 'Draf.',
      status: 'waiting_confirm',
    });
    expect(res.status).toBe(422);
  });

  it('refuses "Tandai final" on a project event with 409 WRONG_STATE', async () => {
    const e = await events.event({ creator: host, project });
    auth.as(host);
    const res = await call('PUT', `${BASE}/${e.id}/note`, { body: 'Hasil.', status: 'confirmed' });
    expectApiError(res, 409, 'WRONG_STATE');
    expect(res.body.error).toBe(CONFIRM_VIA_OUTCOMES);
  });

  it('still marks the minutes of a personal event final', async () => {
    const e = await events.event({ creator: host, project: null });
    auth.as(host);
    const res = await call('PUT', `${BASE}/${e.id}/note`, { body: 'Hasil.', status: 'confirmed' });
    expect(res.status).toBe(200);
    expect(res.body.badge).toBe('confirmed');
  });
});
