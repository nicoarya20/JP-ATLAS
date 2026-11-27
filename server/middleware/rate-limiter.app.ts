/**
 * Per-user rate limit for `/api/app` (H-I6), applied by appContext's derive right after
 * resolveActor: the actor is reused, so the check costs no extra query. Identity is not known
 * in the IP limiter's onRequest hook (it runs before the API-key plugin, and the session is
 * resolved per route), which is why credentialed requests only meet a per-IP ceiling there.
 */
import { rateLimiter, rateLimitKey } from '../rate-limit';
import {
  followGlobalWindow,
  hasCredential,
  isAppApiPath,
  userRateLimiter,
} from '../rate-limit.app';
import { resolveClientIp } from './client-ip';
import { logRateLimit, rateLimitedReply } from './rate-limiter';

type HeaderSink = { headers: Record<string, unknown> };

/**
 * Spends one request of the caller's quota and throws the uniform 429 Response when it is
 * gone. A signed-in caller (`userId`) spends their own bucket; a credential that resolved to
 * nobody (bogus, expired, held) spends the IP bucket onRequest skipped for it. Anonymous
 * requests were already counted per IP, and the global switch and exclusions
 * (`/api/app/inbox/count`) apply as in the IP limiter.
 */
export function enforceAppRateLimit(
  request: Request,
  set: HeaderSink,
  userId: string | null,
): void {
  if (!rateLimiter.config.enabled) return;
  const pathname = new URL(request.url).pathname;
  if (!isAppApiPath(pathname) || rateLimiter.isExcluded(pathname)) return;
  if (!userId && !hasCredential(request.headers)) return;

  const ip = resolveClientIp(request.headers);
  followGlobalWindow(userRateLimiter);
  const r = userId ? userRateLimiter.check(`u:${userId}`) : rateLimiter.check(rateLimitKey(ip));
  set.headers['x-ratelimit-limit'] = String(r.limit);
  set.headers['x-ratelimit-remaining'] = String(r.remaining);
  if (!r.limited) return;

  if (r.episodeStart) {
    void logRateLimit({
      ip,
      path: pathname,
      method: request.method,
      userId,
      headers: request.headers,
    });
  }
  const reply = rateLimitedReply(r);
  // A thrown Response, never `throw status()` (that becomes a 500 inside derive).
  throw new Response(JSON.stringify(reply.body), {
    status: 429,
    headers: {
      'content-type': 'application/json',
      'x-ratelimit-limit': String(r.limit),
      'x-ratelimit-remaining': String(r.remaining),
      ...reply.headers,
    },
  });
}
