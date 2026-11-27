/** The due date of a project over HTTP: KB-3 (a set date moves only via "Perpanjang tenggat") and PRJ-05 (never by an API key). */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { api } from '../../server/api';
import { setApiKeyIdentity } from '../../server/api-keys/identity';
import { db } from '../../server/db';
import { project } from '../../server/db/schema';
import { call, type Json } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'prjdue' });
beforeEach(() => auth.as(null));
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const BASE = '/app/projects';
const row = async (id: string) => (await db.select().from(project).where(eq(project.id, id)))[0];

async function owned() {
  const lead = await f.user({ role: 'project_manager' });
  const p = await f.project({ lead, dueDate: '2030-01-01' });
  return { lead, p };
}

describe('PATCH /app/projects/:id and the due date', () => {
  it('answers 409 DUE_DATE_LOCKED to a PATCH that moves a set due date, and fills an empty one (KB-3)', async () => {
    const { lead, p } = await owned();
    auth.as(lead);
    const moved = await call('PATCH', `${BASE}/${p.id}`, { dueDate: '2030-02-01' });
    expect(moved.status).toBe(409);
    expect(moved.body).toMatchObject({ code: 'DUE_DATE_LOCKED' });
    expect(moved.body.error).toContain('Perpanjang tenggat');
    expect((await row(p.id))?.dueDate).toBe('2030-01-01');
    const empty = await f.project({ lead, dueDate: null });
    const filled = await call('PATCH', `${BASE}/${empty.id}`, { dueDate: '2030-02-01' });
    expect(filled.status).toBe(200);
    expect(filled.body.dueDate).toBe('2030-02-01');
  });

  it('refuses a due date sent by an API key, but lets the key edit other details (PRJ-05)', async () => {
    const { lead, p } = await owned();
    const send = async (body: Json) => {
      const request = new Request(`http://localhost/api${BASE}/${p.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      setApiKeyIdentity(request, {
        keyId: 'prj05-key', // test-only
        keyName: null,
        scopes: ['app:write'],
        user: { id: lead.id, email: lead.email, name: lead.name },
        role: lead.role,
        startedAt: Date.now(),
      });
      const res = await api.handle(request);
      return { status: res.status, body: (await res.json()) as Json };
    };
    const due = await send({ dueDate: '2030-01-01' });
    expect([due.status, due.body.code]).toEqual([403, 'KEY_DUE_DATE_DENIED']);
    const named = await send({ name: 'Dari kunci' });
    expect(named.status).toBe(200);
    expect(await row(p.id)).toMatchObject({ name: 'Dari kunci', dueDate: '2030-01-01' });
  });
});
