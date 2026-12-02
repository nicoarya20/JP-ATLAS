/** Server-side translation and API error mapping: tServer, errorText, describeApiError in both languages. */
import { describe, expect, test } from 'bun:test';
import { errorText } from '../app/i18n/error-text';
import { ApiError, describeApiError } from '../app/lib/http';
import { tServer } from '../server/i18n/translate';
import { PM_ERRORS } from '../server/pm/errors';

describe('tServer', () => {
  test('returns the dictionary of the requested language', () => {
    expect(tServer('id', 'errors').rateLimitedWrites(5)).toBe(
      'Terlalu banyak perubahan. Coba lagi dalam 5 detik.',
    );
    expect(tServer('en', 'errors').rateLimitedWrites(5)).toBe(
      'Too many changes. Try again in 5 seconds.',
    );
  });

  test('falls back to Indonesian when the locale is missing', () => {
    expect(tServer(undefined, 'common').undo).toBe('Urungkan');
  });
});

describe('errorText', () => {
  const idMessage = PM_ERRORS.NOT_MANAGER.message;

  test('Indonesian keeps the server message word for word', () => {
    expect(errorText('id', 'NOT_MANAGER', idMessage)).toBe(idMessage);
    expect(errorText('id', 'NOT_FOUND', 'Tugas tidak ditemukan.')).toBe('Tugas tidak ditemukan.');
  });

  test('English translates a known code', () => {
    expect(errorText('en', 'NOT_MANAGER', idMessage)).toBe(
      'Only managers of this project can do this.',
    );
  });

  test('English falls back to the server message for an unknown or missing code', () => {
    expect(errorText('en', 'SOMETHING_NEW', 'Pesan server')).toBe('Pesan server');
    expect(errorText('en', undefined, 'Pesan server')).toBe('Pesan server');
    expect(errorText('en', 'constructor', 'Pesan server')).toBe('Pesan server');
  });

  test('every PM code has an English line', () => {
    for (const code of Object.keys(PM_ERRORS)) {
      expect(errorText('en', code, 'x'), code).not.toBe('x');
    }
  });
});

describe('describeApiError', () => {
  const forbidden = new ApiError({
    status: 403,
    code: 'NOT_ADMIN',
    message: PM_ERRORS.NOT_ADMIN.message,
  });

  test('Indonesian output is unchanged', () => {
    expect(describeApiError(forbidden, 'id')).toBe(PM_ERRORS.NOT_ADMIN.message);
    expect(describeApiError(new ApiError({ status: 401 }), 'id')).toBe(
      'Sesi Anda sudah berakhir. Masuk lagi untuk melanjutkan.',
    );
    expect(describeApiError(new ApiError({ status: 500, requestId: 'r1' }), 'id')).toBe(
      'Terjadi kesalahan di server. Coba lagi; sebutkan kode r1 bila melapor.',
    );
    expect(describeApiError(new TypeError('x'), 'id')).toBe(
      'Tidak bisa terhubung ke server. Periksa koneksi internet, lalu coba lagi.',
    );
  });

  test('English output uses the catalog', () => {
    expect(describeApiError(forbidden, 'en')).toBe('Only admins can do this.');
    expect(describeApiError(new ApiError({ status: 404 }), 'en')).toBe(
      'Item not found. It may have been deleted; reload the page.',
    );
    expect(describeApiError(new ApiError({ status: 500, requestId: 'r1' }), 'en')).toContain('r1');
    expect(
      describeApiError(
        new ApiError({
          status: 422,
          message: 'x',
          issues: [{ path: 'a', message: 'Wajib diisi' }],
        }),
        'en',
      ),
    ).toBe('Check your input: Wajib diisi');
  });
});

describe('requestLocale', () => {
  const NO_SUCH_USER = 'user-without-profile-i18n-test'; // test-only

  test('falls back to the cookie, then Indonesian, when the caller has no profile', async () => {
    const { requestLocale, localeGetter } = await import('../server/i18n/request-locale');
    const withCookie = new Request('http://x.test/', { headers: { cookie: 'mk-locale=en' } });
    expect(await requestLocale(withCookie, NO_SUCH_USER)).toBe('en');
    expect(await requestLocale(new Request('http://x.test/'), NO_SUCH_USER)).toBe('id');
    const get = localeGetter(withCookie, NO_SUCH_USER);
    expect(await get()).toBe('en');
    expect(get()).toBe(get()); // memoised: one lookup per request
  });
});
