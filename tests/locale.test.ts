/** Language preference: cookie parsing, Accept-Language negotiation, formatting helpers. */
import { describe, expect, test } from 'bun:test';
import { dayjsLocale, localeTag, plural } from '../app/i18n/format';
import { localeFromMatches } from '../app/i18n/meta';
import { formatLeaveDay, formatLeaveRange } from '../server/leave/leave.format';
import {
  isLocale,
  LOCALE_COOKIE,
  localeCookie,
  parseAcceptLanguage,
  readLocaleCookie,
} from '../server/locale';

const withCookie = (cookie: string) => new Request('http://x/', { headers: { cookie } });

describe('locale cookie', () => {
  test('reads the two known values and ignores anything else', () => {
    expect(readLocaleCookie(withCookie(`${LOCALE_COOKIE}=en`))).toBe('en');
    expect(readLocaleCookie(withCookie(`a=1; ${LOCALE_COOKIE}=id`))).toBe('id');
    expect(readLocaleCookie(withCookie(`${LOCALE_COOKIE}=fr`))).toBeNull();
    expect(readLocaleCookie(new Request('http://x/'))).toBeNull();
  });

  test('writes a year-long Lax cookie', () => {
    expect(localeCookie('en')).toBe('mk-locale=en; Path=/; Max-Age=31536000; SameSite=Lax');
    expect(isLocale('en') && !isLocale('EN')).toBe(true);
  });
});

describe('parseAcceptLanguage', () => {
  test.each([
    ['en-US,en;q=0.9', 'en'],
    ['id-ID,id;q=0.9,en;q=0.5', 'id'],
    ['fr-FR,fr;q=0.9,en;q=0.8', 'en'],
    ['en;q=0.4,id;q=0.8', 'id'],
    ['fr,de', null],
    ['en;q=0', null],
    ['', null],
  ])('%p -> %p', (header, expected) => {
    expect(parseAcceptLanguage(header)).toBe(expected as never);
  });

  test('missing header is null', () => {
    expect(parseAcceptLanguage(null)).toBeNull();
  });
});

describe('formatting', () => {
  test('tags, dayjs names and plurals', () => {
    expect(localeTag('id')).toBe('id-ID');
    expect(localeTag('en')).toBe('en-GB');
    expect(dayjsLocale('en')).toBe('en-gb');
    expect(plural('en', 1, { one: 'day', other: 'days' })).toBe('day');
    expect(plural('en', 3, { one: 'day', other: 'days' })).toBe('days');
    expect(plural('id', 1, { one: 'hari', other: 'hari' })).toBe('hari');
  });

  test('English dates read "2 Dec 2026"; Indonesian stays as before', () => {
    expect(formatLeaveDay('2026-12-02', 'en')).toBe('2 Dec 2026');
    expect(formatLeaveDay('2026-12-02')).toBe('2 Des 2026');
    expect(formatLeaveRange('2026-10-14', '2026-10-16', 'en')).toBe('14–16 Oct 2026');
    expect(
      Intl.DateTimeFormat(localeTag('en'), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date('2026-12-02T00:00:00Z')),
    ).toBe('2 Dec 2026');
  });

  test('meta() reads the language from the root match, falling back to Indonesian', () => {
    expect(localeFromMatches([{ id: 'root', loaderData: { locale: 'en' } }])).toBe('en');
    expect(localeFromMatches([{ id: 'root', loaderData: { locale: 'xx' } }])).toBe('id');
    expect(localeFromMatches([undefined, { id: 'other' }])).toBe('id');
  });
});
