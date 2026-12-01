/** Server-only, per-request read of the signed-in user's profile display preferences (language, text size). */
import { eq } from 'drizzle-orm';
import { auth } from './auth';
import { db } from './db';
import { profile } from './db/schema';
import { hadSessionCookie } from './guard';
import { processLog } from './ssr-log';

export type ProfilePrefs = { locale: string | null; textSize: string | null };
/** `signedIn: false` = no valid session; `prefs: null` = signed in but no profile row (or lookup failed). */
export type PrefsLookup = { signedIn: boolean; prefs: ProfilePrefs | null };

// Keyed by Request so the root loader's locale and text-size lookups share one session + profile query.
const cache = new WeakMap<Request, Promise<PrefsLookup>>();

async function lookup(request: Request): Promise<PrefsLookup> {
  if (!hadSessionCookie(request)) return { signedIn: false, prefs: null };
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return { signedIn: false, prefs: null };
    const [row] = await db
      .select({ locale: profile.locale, textSize: profile.textSize })
      .from(profile)
      .where(eq(profile.userId, session.user.id))
      .limit(1);
    return { signedIn: true, prefs: row ?? null };
  } catch (e) {
    // Only the error class is logged: driver messages can echo query parameters (user id).
    processLog(
      'warn',
      { err: e instanceof Error ? e.name : 'unknown' },
      'profile prefs lookup failed',
    );
    return { signedIn: true, prefs: null };
  }
}

/** The caller's profile preferences, looked up once per request. */
export function loadProfilePrefs(request: Request): Promise<PrefsLookup> {
  let hit = cache.get(request);
  if (!hit) {
    hit = lookup(request);
    cache.set(request, hit);
  }
  return hit;
}
