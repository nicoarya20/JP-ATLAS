/**
 * Guard sweep for every /api/settings endpoint (P13 RD-02, AD-03, §9 R2). Three groups are an
 * Admin's to write — `PUT /settings/branding` (RD-02), the announcement banner and the sign-in
 * policy (AD-03) — so this file is the proof that nothing *else* moved with them: the route table
 * is swept, every row declares the roles allowed to call it, and every other role is checked to be
 * turned away without the row being touched. The technical switches (rate-limit, retention,
 * features, maintenance) stay super-admin, which is the boundary AD-03 promised to keep.
 *
 * Adding a settings endpoint means adding its row to ALLOWED below, or this suite goes red — a
 * new write must state who may call it instead of inheriting the sweep silently.
 *
 * Denial is the uniform API error (H-E11): an anonymous caller gets a JSON 401 `UNAUTHORIZED`, a
 * signed-in caller with the wrong role a JSON 403 `FORBIDDEN`, both `{ error, code, status,
 * requestId }`. Until 27 Nov 2026 it was a 302 to the caller's home, because `requireRole` /
 * `requireAnyRole` are also the page-loader guards; they now answer by request path, so pages keep
 * their redirect. The routes are mounted under the real `/api` prefix below for that reason. What
 * the sweep really guards is the escalation risk: the call never succeeds and nothing is written.
 */
import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import Elysia from 'elysia';
import { settingsApi } from '../../server/api/settings';
import { settingsOpsApi } from '../../server/api/settings-ops';
import { apiErrorPlugin } from '../../server/api-error';
import { requiredScope, roleAllowsScope } from '../../server/api-keys/scopes';
import { db } from '../../server/db';
import { appSetting } from '../../server/db/schema';
import { ROLES } from '../../server/permissions';
import { invalidateSettingsCache } from '../../server/settings.core';
import { getBranding } from '../../server/settings-branding';
import { installAuthSpies } from '../support/auth';

// The real error plugin and the real guards run; only the session and role lookups are spied,
// because replacing the guard module leaks into unrelated files of the same run.
// Under the real `/api` prefix: the guard answers JSON only for API paths (H-E11).
const app = new Elysia({ prefix: '/api' })
  .use(apiErrorPlugin())
  .use(settingsApi)
  .use(settingsOpsApi);
const authSpies = installAuthSpies();

const EVERY_ROLE = Object.values(ROLES);
const SUPER_ADMIN_ONLY = [ROLES.SUPER_ADMIN];

/** A valid body per route, so schema validation can never answer before the guard does. */
const BODY: Record<string, unknown> = {
  'PUT /settings/': { emailAuthEnabled: false, signupEnabled: true },
  'PUT /settings/rate-limit': { rateLimitEnabled: true },
  'PUT /settings/retention': {
    visitDays: null,
    loginDays: null,
    rateLimitDays: null,
    auditDays: null,
    apiUsageDays: null,
  },
  'PUT /settings/features': { flags: [] },
  'PUT /settings/branding': { appName: null, appTagline: null, supportUrl: null },
  'PUT /settings/maintenance': { enabled: false, message: null, allowRoles: null },
  'PUT /settings/announcement': {
    text: 'Halo',
    level: 'info',
    active: false,
    dismissibleUntil: null,
  },
  'PUT /settings/access-policy': {
    requiresApproval: null,
    defaultRole: null,
    invitationTtlDays: null,
  },
  'PUT /settings/team-time-zone': { zone: null },
  'PUT /settings/team-notifications': {
    news: true,
    eventReminder: true,
    eventReminderMinutes: [1440, 30],
  },
};

/**
 * Who may call each settings route. `null` = public (the login page reads it without a session).
 * Branding is the one row RD-02 widened; §3 D5 keeps `features` super-admin on purpose, and the
 * rate-limit / retention / maintenance rows are the ones the plan forbids touching.
 */
const ALLOWED: Record<string, readonly string[] | null> = {
  'GET /settings/': null,
  'GET /settings/all': SUPER_ADMIN_ONLY,
  'PUT /settings/': SUPER_ADMIN_ONLY,
  'PUT /settings/rate-limit': SUPER_ADMIN_ONLY,
  'DELETE /settings/rate-limit': SUPER_ADMIN_ONLY,
  'PUT /settings/retention': SUPER_ADMIN_ONLY,
  'POST /settings/retention/run': SUPER_ADMIN_ONLY,
  'PUT /settings/features': SUPER_ADMIN_ONLY,
  'PUT /settings/branding': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  'PUT /settings/maintenance': SUPER_ADMIN_ONLY,
  'GET /settings/announcement': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  'PUT /settings/announcement': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  'DELETE /settings/announcement': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  'GET /settings/access-policy': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  'PUT /settings/access-policy': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  // QC-09: the team time zone is an organisation fact Admin owns, like branding.
  'GET /settings/team-time-zone': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  'PUT /settings/team-time-zone': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  // M09: the team's notification defaults belong to Admin too.
  'GET /settings/team-notifications': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  'PUT /settings/team-notifications': [ROLES.ADMIN, ROLES.SUPER_ADMIN],
};

type Row = { method: string; path: string };
const labelOf = (r: Row) => `${r.method} ${r.path}`;
const ROUTES: string[] = [...settingsApi.routes, ...settingsOpsApi.routes]
  .map((r) => r as Row)
  // A route table read off the sub-apps carries no `/api`; the sweep labels stay prefix-free.
  .filter((r) => r.method !== 'HEAD' && r.method !== 'OPTIONS')
  .map(labelOf)
  .sort();

async function call(label: string) {
  const [method, path] = label.split(' ');
  const body = BODY[label];
  const res = await app.handle(
    new Request(`http://localhost/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      // A redirect must be observable (and fail the test), not followed into the HTML it points at.
      redirect: 'manual',
    }),
  );
  return res;
}

/** The uniform denial body; `location` null proves the API caller is no longer redirected. */
async function expectJsonDenial(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('location')).toBeNull();
  expect(res.headers.get('content-type')).toContain('application/json');
  const body = (await res.json()) as Record<string, unknown>;
  expect(body).toMatchObject({ code, status });
  expect(typeof body.error).toBe('string');
  expect(typeof body.requestId).toBe('string');
}

/** Every route × every role that may not call it. */
const DENIED: Array<{ label: string; role: string }> = ROUTES.flatMap((label) => {
  const allowed = ALLOWED[label];
  if (!allowed) return [];
  return EVERY_ROLE.filter((r) => !allowed.includes(r)).map((role) => ({ label, role }));
});

async function clearSettingsRow() {
  await db.delete(appSetting).where(eq(appSetting.id, 'singleton'));
  invalidateSettingsCache();
}

beforeEach(() => authSpies.as(null));
afterAll(clearSettingsRow);

describe('/api/settings guard sweep', () => {
  test('the route table is exactly the table ALLOWED describes (a vacuous sweep must fail)', () => {
    expect(ROUTES).toEqual(Object.keys(ALLOWED).sort());
    expect(DENIED.length).toBeGreaterThan(20);
  });

  test.each(DENIED)('$label: $role is turned away', async ({ label, role }) => {
    authSpies.as({ id: `u-${role}`, role });
    await expectJsonDenial(await call(label), 403, 'FORBIDDEN');
  });

  test.each(ROUTES.filter((l) => ALLOWED[l] !== null))(
    '%s: an anonymous caller gets a JSON 401',
    async (label) => {
      await expectJsonDenial(await call(label), 401, 'UNAUTHORIZED');
    },
  );
});

describe('RD-02 stays on the cookie path: an API key cannot carry it', () => {
  test('settings:write is still super-admin-only, so an Admin key may not write branding', () => {
    // One scope covers all of /api/settings, so widening it would hand an Admin far more than
    // branding. RD-02 therefore moves the session guard only; `scopes.ts` is left alone.
    expect(requiredScope('PUT', '/api/settings/branding')).toBe('settings:write');
    expect(roleAllowsScope(ROLES.ADMIN, 'settings:write')).toBe(false);
    expect(roleAllowsScope(ROLES.SUPER_ADMIN, 'settings:write')).toBe(true);
  });
});

describe('RD-02: branding is the only settings group Admin may write', () => {
  const ADMIN = { id: 'u-rd02-admin', email: 'rd02-admin@example.test', role: ROLES.ADMIN }; // test-only
  const put = (path: string, body: unknown) =>
    app.handle(
      new Request(`http://localhost/api${path}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'manual',
      }),
    );

  beforeEach(() => authSpies.as(ADMIN));
  afterAll(clearSettingsRow);

  test('admin writes branding and the new name becomes the effective one', async () => {
    const res = await put('/settings/branding', {
      appName: '  Koperasi Maju  ',
      appTagline: null,
      supportUrl: null,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ appName: 'Koperasi Maju', appTagline: null });
    invalidateSettingsCache();
    expect((await getBranding()).appName).toBe('Koperasi Maju');
  });

  test('admin may not write feature flags (§3 D5) and no flag is stored', async () => {
    const res = await put('/settings/features', {
      flags: [{ key: 'trash', enabled: false, description: 'dimatikan admin' }],
    });
    await expectJsonDenial(res, 403, 'FORBIDDEN');
    invalidateSettingsCache();
    const [row] = await db.select().from(appSetting).where(eq(appSetting.id, 'singleton')).limit(1);
    expect(row?.featureFlags ?? null).toBeNull();
  });

  test.each([
    ['/settings/', { emailAuthEnabled: true, signupEnabled: false }],
    ['/settings/rate-limit', { rateLimitEnabled: false }],
    [
      '/settings/retention',
      { visitDays: 1, loginDays: null, rateLimitDays: null, auditDays: null, apiUsageDays: null },
    ],
    ['/settings/maintenance', { enabled: true, message: 'x', allowRoles: null }],
  ] as const)('admin stays locked out of %s', async (path, body) => {
    await expectJsonDenial(await put(path, body), 403, 'FORBIDDEN');
  });
});
