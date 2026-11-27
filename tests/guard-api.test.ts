/**
 * H-E11: `requireRole` / `requireAnyRole` serve page loaders and API files alike. A page request
 * keeps its redirect; an `/api/*` request gets the uniform JSON error (`server/api-error.ts`)
 * instead, so a `fetch()` never follows a 302 into HTML. Who may do what is unchanged — only the
 * shape of the refusal differs by path.
 */
import { beforeEach, describe, expect, test } from 'bun:test';
import {
  FORBIDDEN_MESSAGE,
  isApiRequest,
  requireAnyRole,
  requireRole,
  requireUser,
} from '../server/guard';
import { ROLES } from '../server/permissions';
import { installAuthSpies } from './support/auth';

const authSpies = installAuthSpies();
const at = (path: string) => new Request(`http://localhost${path}`);

/** The Response a guard throws, or null when it let the caller through. */
async function thrownBy(fn: () => Promise<unknown>): Promise<Response | null> {
  try {
    await fn();
    return null;
  } catch (thrown) {
    if (thrown instanceof Response) return thrown;
    throw thrown;
  }
}

async function jsonOf(res: Response | null) {
  expect(res).not.toBeNull();
  expect(res?.headers.get('location')).toBeNull();
  expect(res?.headers.get('content-type')).toContain('application/json');
  return (await res?.json()) as Record<string, unknown>;
}

beforeEach(() => authSpies.as(null));

describe('isApiRequest', () => {
  test.each([
    ['/api/settings/branding', true],
    ['/api', true],
    ['/api/', true],
    ['/apiary', false],
    ['/dashboard/settings', false],
    ['/dashboard/settings.data', false],
    ['/app/api/x', false],
  ])('%s → %p', (path, expected) => {
    expect(isApiRequest(at(path))).toBe(expected);
  });
});

describe('API request: JSON refusal', () => {
  test('anonymous → 401 UNAUTHORIZED with the uniform body', async () => {
    const res = await thrownBy(() => requireRole(at('/api/settings/all'), ROLES.SUPER_ADMIN));
    expect(res?.status).toBe(401);
    const body = await jsonOf(res);
    expect(body).toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
      method: 'GET',
      path: '/api/settings/all',
    });
    expect(typeof body.requestId).toBe('string');
    expect(res?.headers.get('x-request-id')).toBe(body.requestId as string);
  });

  test('wrong role → 403 FORBIDDEN, not a redirect to the caller’s home', async () => {
    authSpies.as({ id: 'g-admin', role: ROLES.ADMIN });
    const res = await thrownBy(() => requireAnyRole(at('/api/logs'), [ROLES.SUPER_ADMIN]));
    expect(res?.status).toBe(403);
    expect(await jsonOf(res)).toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
      error: FORBIDDEN_MESSAGE,
    });
  });

  test.each([
    ['pending', 'ACCOUNT_PENDING'],
    ['rejected', 'ACCOUNT_REJECTED'],
  ])('%s account → 403 %s (same codes as /api/app)', async (approvalStatus, code) => {
    authSpies.as({ id: `g-${approvalStatus}`, role: ROLES.MEMBER, approvalStatus });
    const res = await thrownBy(() => requireUser(at('/api/me')));
    expect(res?.status).toBe(403);
    expect((await jsonOf(res)).code).toBe(code);
  });

  test('banned account → 401, answered like a signed-out caller (X3 M18)', async () => {
    authSpies.as({ id: 'g-banned', role: ROLES.MEMBER, banned: true });
    const res = await thrownBy(() => requireUser(at('/api/me')));
    expect(res?.status).toBe(401);
    expect((await jsonOf(res)).code).toBe('UNAUTHORIZED');
  });

  test('an allowed role still passes', async () => {
    authSpies.as({ id: 'g-super', role: ROLES.SUPER_ADMIN });
    const actor = await requireAnyRole(at('/api/settings/all'), [ROLES.SUPER_ADMIN]);
    expect(actor.role).toBe(ROLES.SUPER_ADMIN);
  });
});

describe('page request: redirect unchanged', () => {
  test('anonymous page → 302 /login', async () => {
    const res = await thrownBy(() => requireRole(at('/dev'), ROLES.SUPER_ADMIN));
    expect(res?.status).toBe(302);
    expect(res?.headers.get('location')).toBe('/login');
  });

  test('wrong role on a `.data` loader request → 302 to the caller’s home', async () => {
    authSpies.as({ id: 'g-member', role: ROLES.MEMBER });
    const res = await thrownBy(() =>
      requireAnyRole(at('/dashboard/settings.data'), [ROLES.ADMIN, ROLES.SUPER_ADMIN]),
    );
    expect(res?.status).toBe(302);
    expect(res?.headers.get('location')).toBe('/app');
  });
});
