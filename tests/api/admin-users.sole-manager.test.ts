/**
 * AD-17 / M08 through the real router: `/dashboard/users` asks who alone manages live projects
 * before a ban, a rejection or a deletion, and the writes refuse a sole manager with 409
 * `SOLE_MANAGER`. Better Auth's ban and removeUser are stubbed: this layer decides before either
 * is ever called.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { SOLE_MANAGER_CODE } from '../../server/account/delete-guard';
import * as auditMod from '../../server/audit';
import { auth } from '../../server/auth';
import { rateLimiter } from '../../server/rate-limit';
import { call, expectApiError } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';

const authAs = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'solemgr' });
const stubs: Array<{ mockRestore(): void; mockClear(): void }> = [];
let ban: ReturnType<typeof spyOn>;
let removeUser: ReturnType<typeof spyOn>;
beforeAll(() => {
  ban = spyOn(auth.api, 'banUser').mockImplementation((async () => ({})) as never);
  removeUser = spyOn(auth.api, 'removeUser').mockImplementation((async () => ({})) as never);
  stubs.push(
    ban,
    removeUser,
    spyOn(auditMod, 'audit').mockImplementation(async () => {}),
  );
});
beforeEach(() => {
  authAs.as(null);
  rateLimiter.reset();
  for (const s of stubs) s.mockClear();
});
afterEach(() => cleaner.flushTest());
afterAll(async () => {
  for (const s of stubs) s.mockRestore();
  await cleaner.flushAll();
});

const check = (userId: string) => `/admin/users/${userId}/sole-manager`;

/** `pm` alone manages `solo`; `shared` has a second manager; `done` is finished, so it never blocks. */
async function scene() {
  const admin = await f.user({ role: 'admin' });
  const pm = await f.user({ role: 'project_manager' });
  const other = await f.user({ role: 'project_manager' });
  const solo = await f.project({ lead: pm, name: 'Renovasi dapur' }); // test-only
  await f.project({ lead: pm, members: [[other, 'manager']] });
  await f.project({ lead: pm, status: 'completed' });
  return { admin, pm, other, solo };
}

describe('GET /admin/users/:id/sole-manager', () => {
  it('lists the live projects the person alone manages', async () => {
    const s = await scene();
    authAs.as(s.admin);
    const res = await call('GET', check(s.pm.id));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      soleManager: true,
      projects: [{ id: s.solo.id, name: s.solo.name }],
      total: 1,
    });
    const free = await call('GET', check(s.other.id));
    expect(free.body).toEqual({ soleManager: false, projects: [], total: 0 });
  });

  it('is 404 for an unknown person and 403 for a non-admin', async () => {
    const s = await scene();
    authAs.as(s.admin);
    expectApiError(await call('GET', check('tidak-ada')), 404, 'NOT_FOUND');
    authAs.as(s.pm);
    expect((await call('GET', check(s.other.id))).status).toBe(403);
  });
});

describe('POST /admin/users/:id/ban', () => {
  it('refuses a sole manager with 409 and the projects, before Better Auth is called', async () => {
    const s = await scene();
    authAs.as(s.admin);
    const res = await call('POST', `/admin/users/${s.pm.id}/ban`, { reason: 'resign' });
    expectApiError(res, 409, SOLE_MANAGER_CODE);
    expect(res.body.error).toBe(
      'Orang ini Pengelola tunggal di 1 proyek. Alihkan pengelolanya dulu di halaman Proyek, lalu coba lagi.',
    );
    expect(res.body.projects).toEqual([{ id: s.solo.id, name: s.solo.name }]);
    expect(res.body.total).toBe(1);
    expect(ban).not.toHaveBeenCalled();
  });

  it('bans someone who shares every project with another manager', async () => {
    const s = await scene();
    authAs.as(s.admin);
    const res = await call('POST', `/admin/users/${s.other.id}/ban`, { reason: 'resign' });
    expect(res.status).toBe(200);
    expect(ban).toHaveBeenCalledTimes(1);
  });
});

describe('POST /admin/users/:id/reject', () => {
  it('refuses a pending account that somehow alone manages a project', async () => {
    const admin = await f.user({ role: 'admin' });
    const pending = await f.user({ status: 'pending' });
    await f.project({ lead: pending });
    authAs.as(admin);
    const res = await call('POST', `/admin/users/${pending.id}/reject`, {
      reason: 'Bukan karyawan', // test-only
    });
    expectApiError(res, 409, SOLE_MANAGER_CODE);
    expect(res.body.total).toBe(1);
  });

  it('still rejects an ordinary pending account', async () => {
    const admin = await f.user({ role: 'admin' });
    const pending = await f.user({ status: 'pending' });
    authAs.as(admin);
    const res = await call('POST', `/admin/users/${pending.id}/reject`, {
      reason: 'Bukan karyawan', // test-only
    });
    expect(res.status).toBe(200);
  });
});

describe('DELETE /admin/users/:id (G-04 / H-I1)', () => {
  it('refuses to delete a sole manager with 409 and the projects, before Better Auth is called', async () => {
    const s = await scene();
    const boss = await f.user({ role: 'super-admin' });
    authAs.as(boss);
    const res = await call('DELETE', `/admin/users/${s.pm.id}`);
    expectApiError(res, 409, SOLE_MANAGER_CODE);
    expect(res.body.projects).toEqual([{ id: s.solo.id, name: s.solo.name }]);
    expect(res.body.total).toBe(1);
    expect(removeUser).not.toHaveBeenCalled();
  });

  it('deletes someone who shares every project with another manager', async () => {
    const s = await scene();
    const boss = await f.user({ role: 'super-admin' });
    authAs.as(boss);
    const res = await call('DELETE', `/admin/users/${s.other.id}`);
    expect(res.status).toBe(200);
    expect(removeUser).toHaveBeenCalledTimes(1);
  });

  it('an Admin is still refused for not being Super-admin, before the projects are read', async () => {
    const s = await scene();
    authAs.as(s.admin);
    expect((await call('DELETE', `/admin/users/${s.pm.id}`)).status).toBe(403);
    expect(removeUser).not.toHaveBeenCalled();
  });
});
