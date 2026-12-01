/** resolveLocale order: cookie, then profile (signed in), then Accept-Language (logged out only), then 'id'. */
import { afterAll, afterEach, describe, expect, test } from 'bun:test';
import { db } from '../server/db';
import { profile } from '../server/db/schema';
import { LOCALE_COOKIE } from '../server/locale';
import { resolveLocale } from '../server/locale.loader';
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
  test('the cookie wins over everything', async () => {
    const me = await users.user();
    await db.insert(profile).values({ userId: me.id, locale: 'id' });
    auth.as(me);
    const request = req({
      cookie: `${SESSION}; ${LOCALE_COOKIE}=en`,
      'accept-language': 'id',
    });
    expect(await resolveLocale(request)).toBe('en');
  });

  test('a signed-in user without a cookie gets the profile language, not Accept-Language', async () => {
    const me = await users.user();
    await db.insert(profile).values({ userId: me.id, locale: 'en' });
    auth.as(me);
    expect(await resolveLocale(req({ cookie: SESSION, 'accept-language': 'id' }))).toBe('en');
  });

  test('a signed-in user with a default profile stays Indonesian even if the browser prefers English', async () => {
    const me = await users.user();
    await db.insert(profile).values({ userId: me.id });
    auth.as(me);
    expect(await resolveLocale(req({ cookie: SESSION, 'accept-language': 'en-US' }))).toBe('id');
  });

  test('a visitor without a session follows Accept-Language', async () => {
    expect(await resolveLocale(req({ 'accept-language': 'en-GB,en;q=0.8' }))).toBe('en');
    expect(await resolveLocale(req({ 'accept-language': 'fr' }))).toBe('id');
  });

  test('an expired session cookie falls back to Accept-Language', async () => {
    auth.as(null);
    expect(await resolveLocale(req({ cookie: SESSION, 'accept-language': 'en' }))).toBe('en');
  });

  test('no signals at all is Indonesian', async () => {
    expect(await resolveLocale(req({}))).toBe('id');
    expect(await resolveLocale(req({ cookie: `${LOCALE_COOKIE}=klingon` }))).toBe('id');
  });
});
