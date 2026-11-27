/** H-I6: per-user rate limit on /api/app (session or API key owner), per-IP ceiling, exclusions. */
import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { Elysia } from 'elysia';
import { appContext } from '../../server/api/app-context';
import { apiErrorPlugin } from '../../server/api-error';
import { setApiKeyIdentity } from '../../server/api-keys/identity';
import { env } from '../../server/env';
import * as guardMod from '../../server/guard';
import { CLIENT_IP_HEADER } from '../../server/middleware/client-ip';
import * as limiterMod from '../../server/middleware/rate-limiter';
import { rateLimiter } from '../../server/rate-limit';
import {
  appIpRateLimiter,
  hasCredential,
  isAppApiPath,
  userRateLimiter,
} from '../../server/rate-limit.app';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createUserFactory } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const users = createUserFactory(cleaner, { tag: 'rlapp' });

const IP_LIMIT = 2;
const USER_LIMIT = 3;
const CEILING = 20;
const SHARED_IP = '203.0.113.7'; // test-only: documentation range
const SESSION = { cookie: 'better-auth.session_token=test-only-token' };
const API_KEY = { 'x-api-key': 'sp_live_test_only' };

const logged = spyOn(limiterMod, 'logRateLimit').mockImplementation(async () => {});
const mini = new Elysia({ prefix: '/api' })
  .use(apiErrorPlugin())
  .use(limiterMod.rateLimitPlugin())
  .use(
    new Elysia({ prefix: '/app' })
      .use(appContext)
      .get('/ping', ({ actor }) => ({ id: actor.user.id }))
      .get('/inbox/count', () => ({ count: 0 })),
  );

const send = (
  path: string,
  headers: Record<string, string> = {},
  identity?: (r: Request) => void,
) => {
  const request = new Request(`http://localhost/api/app${path}`, {
    headers: { [CLIENT_IP_HEADER]: SHARED_IP, ...headers },
  });
  identity?.(request);
  return mini.handle(request);
};
const statuses = async (n: number, run: () => Promise<Response>) => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((await run()).status);
  return out;
};
const ok = (n: number) => Array(n).fill(200);

function resetAll() {
  rateLimiter.configure({
    enabled: true,
    limit: IP_LIMIT,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });
  userRateLimiter.configure({ limit: USER_LIMIT });
  appIpRateLimiter.configure({ limit: CEILING });
  for (const l of [rateLimiter, userRateLimiter, appIpRateLimiter]) l.reset();
  logged.mockClear();
  auth.as(null);
}

beforeEach(resetAll);
afterEach(() => cleaner.flushTest());
afterAll(async () => {
  rateLimiter.configure({
    enabled: true,
    limit: env.RATE_LIMIT_MAX,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });
  userRateLimiter.configure({ limit: env.RATE_LIMIT_USER_MAX });
  appIpRateLimiter.configure({ limit: env.RATE_LIMIT_APP_IP_MAX });
  for (const l of [rateLimiter, userRateLimiter, appIpRateLimiter]) l.reset();
  logged.mockRestore();
  await cleaner.flushAll();
});

describe('per-user limit on /api/app', () => {
  test('two signed-in users behind one IP do not limit each other', async () => {
    auth.as({ id: 'rl-a', role: 'member' });
    // Past the IP limit (2) but within the user limit (3): the IP bucket is not used.
    expect(await statuses(USER_LIMIT, () => send('/ping', SESSION))).toEqual(ok(USER_LIMIT));
    auth.as({ id: 'rl-b', role: 'member' });
    expect(await statuses(USER_LIMIT, () => send('/ping', SESSION))).toEqual(ok(USER_LIMIT));
  });

  test('one user past the limit → uniform 429 with Retry-After, logged once with the user id', async () => {
    auth.as({ id: 'rl-heavy', role: 'member' });
    const first = await send('/ping', SESSION);
    expect(first.headers.get('x-ratelimit-limit')).toBe(String(USER_LIMIT));
    expect(first.headers.get('x-ratelimit-remaining')).toBe(String(USER_LIMIT - 1));
    await statuses(USER_LIMIT - 1, () => send('/ping', SESSION));

    const blocked = await send('/ping', SESSION);
    expect(blocked.status).toBe(429);
    const body = (await blocked.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ code: 'RATE_LIMITED', status: 429 });
    expect(typeof body.error).toBe('string');
    expect(typeof body.requestId).toBe('string');
    expect(blocked.headers.get('x-request-id')).toBe(body.requestId as string);
    const seconds = body.retryAfterSeconds as number;
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(blocked.headers.get('retry-after')).toBe(String(seconds));
    expect(blocked.headers.get('content-type')).toContain('application/json');

    await send('/ping', SESSION);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0][0]).toMatchObject({
      userId: 'rl-heavy',
      ip: SHARED_IP,
      path: '/api/app/ping',
    });
    auth.as({ id: 'rl-light', role: 'member' });
    expect((await send('/ping', SESSION)).status).toBe(200);
  });

  test('an API key spends its owner’s bucket, shared with their session', async () => {
    const owner = await users.user();
    const asKey = (r: Request) =>
      setApiKeyIdentity(r, {
        keyId: 'rl-key',
        keyName: null,
        scopes: ['app:read'],
        user: { id: owner.id, email: owner.email, name: owner.name },
        role: 'member',
        startedAt: 0,
      });
    expect(await statuses(USER_LIMIT - 1, () => send('/ping', API_KEY, asKey))).toEqual(
      ok(USER_LIMIT - 1),
    );
    auth.as({ id: owner.id, role: 'member' });
    expect((await send('/ping', SESSION)).status).toBe(200);
    expect((await send('/ping', API_KEY, asKey)).status).toBe(429);
  });

  test('the Inbox count stays exempt', async () => {
    auth.as({ id: 'rl-bell', role: 'member' });
    expect(await statuses(USER_LIMIT * 2, () => send('/inbox/count', SESSION))).toEqual(
      ok(USER_LIMIT * 2),
    );
  });

  test('the global switch turns the per-user limit off too', async () => {
    rateLimiter.configure({ enabled: false });
    auth.as({ id: 'rl-off', role: 'member' });
    expect(await statuses(USER_LIMIT * 2, () => send('/ping', SESSION))).toEqual(
      ok(USER_LIMIT * 2),
    );
  });

  test('the per-user window follows the console’s global window', async () => {
    rateLimiter.configure({ windowMs: 1_000 });
    auth.as({ id: 'rl-window', role: 'member' });
    await send('/ping', SESSION);
    expect(userRateLimiter.config.windowMs).toBe(1_000);
  });
});

describe('callers without a resolved user', () => {
  test('anonymous requests stay limited per IP', async () => {
    const res = await statuses(IP_LIMIT + 1, () => send('/ping'));
    expect(res).toEqual([401, 401, 429]);
  });

  test('a bogus credential spends the IP bucket: 429 before 401', async () => {
    const res = await statuses(IP_LIMIT + 1, () => send('/ping', SESSION));
    expect(res).toEqual([401, 401, 429]);
    expect(logged.mock.calls[0][0]).toMatchObject({ userId: null, ip: SHARED_IP });
  });

  test('a flood of credentials meets the per-IP ceiling before any session lookup', async () => {
    appIpRateLimiter.configure({ limit: 2 });
    rateLimiter.configure({ limit: 100 });
    const resolve = spyOn(guardMod, 'resolveActor');
    try {
      auth.as({ id: 'rl-flood', role: 'member' });
      expect(await statuses(3, () => send('/ping', SESSION))).toEqual([200, 200, 429]);
      expect(resolve).toHaveBeenCalledTimes(2);
    } finally {
      resolve.mockRestore();
    }
  });
});

describe('helpers', () => {
  test('isAppApiPath matches /api/app and below only', () => {
    expect(isAppApiPath('/api/app')).toBe(true);
    expect(isAppApiPath('/api/app/tasks')).toBe(true);
    expect(isAppApiPath('/api/apps')).toBe(false);
    expect(isAppApiPath('/api/admin/users')).toBe(false);
  });

  test('hasCredential sees session cookies, API keys and bearer tokens', () => {
    const h = (init: Record<string, string>) => hasCredential(new Headers(init));
    expect(h({})).toBe(false);
    expect(h({ cookie: 'theme=dark' })).toBe(false);
    expect(h({ cookie: 'theme=dark; __Secure-better-auth.session_token=x' })).toBe(true);
    expect(h(SESSION)).toBe(true);
    expect(h(API_KEY)).toBe(true);
    expect(h({ authorization: 'Bearer sp_live_x' })).toBe(true);
    expect(h({ authorization: 'Basic eA==' })).toBe(false);
  });
});
