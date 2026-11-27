/**
 * P11 AD-16 through the real router: deactivate (permanent ban + sessions ended, sole manager
 * refused), revoke every session of one person, and the per-person history with masked emails.
 * Better Auth's ban and `audit()` are stubbed on the write tests; the history reads real rows.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { SOLE_MANAGER_CODE } from '../../server/account/delete-guard';
import { DEACTIVATED_REASON } from '../../server/api/admin-users.deactivated';
import * as auditMod from '../../server/audit';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { auditLog, session } from '../../server/db/schema';
import { rateLimiter } from '../../server/rate-limit';
import { call, expectApiError } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const authAs = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'lifecyc' });
let ban: ReturnType<typeof spyOn>;
let auditSpy: ReturnType<typeof spyOn>;
beforeAll(() => {
  ban = spyOn(auth.api, 'banUser').mockImplementation((async () => ({})) as never);
});
beforeEach(() => {
  authAs.as(null);
  rateLimiter.reset();
  ban.mockClear();
  auditSpy = spyOn(auditMod, 'audit').mockImplementation(async () => {});
});
afterEach(async () => {
  auditSpy.mockRestore();
  await cleaner.flushTest();
});
afterAll(async () => {
  ban.mockRestore();
  await cleaner.flushAll();
});

const HOUR_MS = 3_600_000;
/** Two live sessions for `u`; rows cascade with the user. */
async function sessionsOf(u: TestUser, n = 2) {
  const now = new Date();
  await db.insert(session).values(
    Array.from({ length: n }, (_, i) => ({
      id: `${u.id}-s${i}`,
      token: `${u.id}-t${i}`, // test-only
      userId: u.id,
      createdAt: now,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + HOUR_MS),
    })),
  );
}
const liveSessions = async (u: TestUser) =>
  (await db.select({ id: session.id }).from(session).where(eq(session.userId, u.id))).length;

describe('POST /admin/users/:id/deactivate', () => {
  it('bans permanently with the fixed reason, ends sessions and audits', async () => {
    const admin = await f.user({ role: 'admin' });
    const member = await f.user();
    await sessionsOf(member);
    authAs.as(admin);
    const res = await call('POST', `/admin/users/${member.id}/deactivate`, {});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, revokedSessions: 2 });
    expect(ban).toHaveBeenCalledTimes(1);
    const [call0] = ban.mock.calls[0] ?? [];
    const body = (call0 as { body: Record<string, unknown> }).body;
    expect(body).toEqual({ userId: member.id, banReason: DEACTIVATED_REASON });
    expect(await liveSessions(member)).toBe(0);
    const entry = auditSpy.mock.calls[0]?.[0] as { action: string; targetId: string };
    expect(entry.action).toBe(auditMod.AUDIT_ACTIONS.USER_DEACTIVATE);
    expect(entry.targetId).toBe(member.id);
  });

  it('refuses a sole project manager with 409 before banning', async () => {
    const admin = await f.user({ role: 'admin' });
    const pm = await f.user({ role: 'project_manager' });
    await f.project({ lead: pm });
    authAs.as(admin);
    expectApiError(
      await call('POST', `/admin/users/${pm.id}/deactivate`, {}),
      409,
      SOLE_MANAGER_CODE,
    );
    expect(ban).not.toHaveBeenCalled();
  });

  it('keeps an Admin away from another Admin and from themselves', async () => {
    const admin = await f.user({ role: 'admin' });
    const other = await f.user({ role: 'admin' });
    authAs.as(admin);
    expectApiError(
      await call('POST', `/admin/users/${other.id}/deactivate`, {}),
      403,
      'TARGET_PROTECTED',
    );
    expect((await call('POST', `/admin/users/${admin.id}/deactivate`, {})).status).toBe(403);
    expectApiError(await call('POST', '/admin/users/tidak-ada/deactivate', {}), 404, 'NOT_FOUND');
    expect(ban).not.toHaveBeenCalled();
  });

  it('is refused to a project manager (not an admin)', async () => {
    const pm = await f.user({ role: 'project_manager' });
    const member = await f.user();
    authAs.as(pm);
    expect((await call('POST', `/admin/users/${member.id}/deactivate`, {})).status).toBe(403);
  });
});

describe('POST /admin/users/:id/sessions/revoke', () => {
  it('ends every session of the person and audits the count', async () => {
    const admin = await f.user({ role: 'admin' });
    const member = await f.user();
    await sessionsOf(member, 3);
    authAs.as(admin);
    const res = await call('POST', `/admin/users/${member.id}/sessions/revoke`, {});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ revoked: 3 });
    expect(await liveSessions(member)).toBe(0);
    const entry = auditSpy.mock.calls[0]?.[0] as { action: string; targetType: string };
    expect(entry.action).toBe(auditMod.AUDIT_ACTIONS.SESSION_REVOKE);
    expect(entry.targetType).toBe('user');
  });

  it('leaves another Admin sessions alone', async () => {
    const admin = await f.user({ role: 'admin' });
    const other = await f.user({ role: 'admin' });
    await sessionsOf(other);
    authAs.as(admin);
    expectApiError(
      await call('POST', `/admin/users/${other.id}/sessions/revoke`, {}),
      403,
      'TARGET_PROTECTED',
    );
    expect(await liveSessions(other)).toBe(2);
  });
});

describe('GET /admin/users/:id/history', () => {
  it('lists the whitelisted account actions on the person, newest first, emails masked', async () => {
    const admin = await f.user({ role: 'admin' });
    const member = await f.user();
    const base = Date.now() - HOUR_MS;
    const row = (action: string, minutes: number, targetType = 'user') => {
      const id = crypto.randomUUID();
      cleaner.track('audit', id);
      return {
        id,
        actorId: admin.id,
        actorEmail: 'budi.admin@contoh.com', // test-only
        action,
        targetType,
        targetId: member.id,
        summary: `aksi ${action}`,
        createdAt: new Date(base + minutes * 60_000),
      };
    };
    await db
      .insert(auditLog)
      .values([
        row('user.approve', 1),
        row('user.role.set', 2),
        row('user.impersonate', 3),
        row('user.deactivate', 4),
        row('leave.set', 5, 'leave'),
      ]);
    authAs.as(admin);
    const res = await call('GET', `/admin/users/${member.id}/history`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    const rows = res.body.rows as Array<Record<string, unknown>>;
    expect(rows.map((r) => r.action)).toEqual(['user.deactivate', 'user.role.set', 'user.approve']);
    expect(rows[0]?.actorEmail).toBe('bu••••@contoh.com');
    expect(Object.keys(rows[0] ?? {})).not.toContain('meta');

    const page2 = await call('GET', `/admin/users/${member.id}/history?limit=2&page=2`);
    expect((page2.body.rows as unknown[]).length).toBe(1);
  });

  it('is 404 for an unknown person', async () => {
    const admin = await f.user({ role: 'admin' });
    authAs.as(admin);
    expectApiError(await call('GET', '/admin/users/tidak-ada/history'), 404, 'NOT_FOUND');
  });
});
