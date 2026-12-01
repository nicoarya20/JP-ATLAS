/** resolveLocale order: cookie, then profile (signed in), then Accept-Language (logged out only), then 'id'. */
import { afterAll, afterEach, describe, expect, test } from 'bun:test';
import { auth as authApi } from '../server/auth';
import { db } from '../server/db';
import { profile } from '../server/db/schema';
import { LOCALE_COOKIE } from '../server/locale';
import { resolveLocale } from '../server/locale.loader';
import { resolveTextSize } from '../server/text-size.loader';
import { installAuthSpies } from './support/auth';
import { createCleaner } from './support/cleanup';
import { createUserFactory } from './support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const users = createUserFactory(cleaner, { tag: 'loc' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const SESSION = 'better-auth.session_token=test'; // test-only
const req = (headers: Record<string, string>) => new Request('http://localhost/', { headers });

describe('resolveLocale', () => {
  test('signed in: the profile wins over a different cookie', async () => {
    const me = await users.user();
    await db.insert(profile).values({ userId: me.id, locale: 'en' });
    auth.as(me);
    const request = req({ cookie: `${SESSION}; ${LOCALE_COOKIE}=id`, 'accept-language': 'id' });
    expect(await resolveLocale(request)).toBe('en');
  });

  test('signed in: the profile wins over Accept-Language too', async () => {
    const me = await users.user();
    await db.insert(profile).values({ userId: me.id, locale: 'id' });
    auth.as(me);
    expect(await resolveLocale(req({ cookie: SESSION, 'accept-language': 'en-US' }))).toBe('id');
  });

  test('signed in without a profile row: falls back to the cookie, then Indonesian, never Accept-Language', async () => {
    const me = await users.user();
    auth.as(me);
    expect(await resolveLocale(req({ cookie: `${SESSION}; ${LOCALE_COOKIE}=en` }))).toBe('en');
    expect(await resolveLocale(req({ cookie: SESSION, 'accept-language': 'en' }))).toBe('id');
  });

  test('logged out: cookie, then Accept-Language, then Indonesian', async () => {
    expect(
      await resolveLocale(req({ cookie: `${LOCALE_COOKIE}=en`, 'accept-language': 'id' })),
    ).toBe('en');
    expect(await resolveLocale(req({ 'accept-language': 'en-GB,en;q=0.8' }))).toBe('en');
    expect(await resolveLocale(req({ 'accept-language': 'fr' }))).toBe('id');
    expect(await resolveLocale(req({}))).toBe('id');
    expect(await resolveLocale(req({ cookie: `${LOCALE_COOKIE}=klingon` }))).toBe('id');
  });

  test('an expired session counts as logged out', async () => {
    auth.as(null);
    expect(await resolveLocale(req({ cookie: SESSION, 'accept-language': 'en' }))).toBe('en');
  });

  test('locale and text size share one session lookup per request', async () => {
    const me = await users.user();
    await db.insert(profile).values({ userId: me.id, locale: 'en', textSize: 'besar' });
    auth.as(me);
    const request = req({ cookie: SESSION });
    const calls = () =>
      (authApi.api.getSession as unknown as { mock: { calls: unknown[] } }).mock.calls.length;
    const before = calls();
    const [locale, size] = await Promise.all([resolveLocale(request), resolveTextSize(request)]);
    expect([locale, size]).toEqual(['en', 'besar']);
    expect(calls() - before).toBe(1);
  });
});
