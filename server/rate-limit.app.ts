/**
 * Per-user limits for `/api/app` (H-I6, TD-03). The IP bucket made a family or office behind
 * one NAT share a quota, so signed-in callers spend a bucket keyed by their user id instead.
 * Pure state like rate-limit.ts; the hooks are the IP limiter's onRequest (ceiling below,
 * middleware/rate-limiter.ts) and appContext's derive (per user, middleware/rate-limiter.app.ts).
 */
import { env } from './env';
import { PRUNE_INTERVAL_MS, RateLimiter, rateLimiter } from './rate-limit';

const APP_API_PREFIX = '/api/app';
/** Same cookie as guard.ts `hadSessionCookie`, repeated so the limiter does not load Better Auth. */
const SESSION_COOKIE = /(^|;\s*)(__Secure-)?better-auth\.session_token=/;
const BEARER = 'Bearer ';

/** True for `/api/app` and everything under it. */
export function isAppApiPath(pathname: string): boolean {
  return pathname === APP_API_PREFIX || pathname.startsWith(`${APP_API_PREFIX}/`);
}

/** The request carries a session cookie or an API key / bearer token. Validity is not checked. */
export function hasCredential(headers: Headers): boolean {
  if (headers.get('x-api-key') || headers.get('authorization')?.startsWith(BEARER)) return true;
  return SESSION_COOKIE.test(headers.get('cookie') ?? '');
}

/** One bucket per signed-in user (`u:<id>`) for `/api/app`; an API key spends its owner's. */
export const userRateLimiter = new RateLimiter({
  limit: env.RATE_LIMIT_USER_MAX,
  excludePrefixes: [],
});

/** Per-IP ceiling for credentialed `/api/app` requests, so people behind one NAT fit under it. */
export const appIpRateLimiter = new RateLimiter({
  limit: env.RATE_LIMIT_APP_IP_MAX,
  excludePrefixes: [],
});

/**
 * Keep `target` on the global limiter's window, which the settings console may change at
 * runtime (on/off and exclusions are read from the global limiter by the hooks themselves).
 */
export function followGlobalWindow(target: RateLimiter, global: RateLimiter = rateLimiter): void {
  const { windowMs } = global.config;
  if (target.config.windowMs !== windowMs) target.configure({ windowMs });
}

for (const limiter of [userRateLimiter, appIpRateLimiter]) {
  setInterval(() => limiter.prune(), PRUNE_INTERVAL_MS).unref?.();
}
