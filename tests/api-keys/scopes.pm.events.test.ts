/**
 * Scope decisions for the meeting photo and outcome routes (05-events #8 #16 #18), split from
 * `scopes.pm.test.ts` (400-line test cap): confirming and deleting a photo are session only, the
 * rest stays open to keys, and an API key on the confirm route is refused at the HTTP level.
 */
import { describe, expect, test } from 'bun:test';
import { Elysia } from 'elysia';
import { appApi } from '../../server/api/app';
import { requiredScope } from '../../server/api-keys/scopes';
import { isPmKeyDenied, PM_DENY_OWNER } from '../../server/api-keys/scopes.pm';
import { API_KEY_PREFIX } from '../../server/auth';
import { call } from '../support/api';

const appRoutes = new Elysia({ prefix: '/api' })
  .use(appApi)
  .routes.filter((r) => r.path.startsWith('/api/app/'));
// Denied routes answer before the key is verified, so any well-formed key (whatever its scopes,
// `app:write` included) shows the decision.
const key = { 'x-api-key': `${API_KEY_PREFIX}not-a-real-key` }; // test-only

describe('Meeting photo and outcome routes', () => {
  test('confirming outcomes and deleting a photo are session only', () => {
    for (const [m, p] of [
      ['POST', '/api/app/events/e1/outcomes/confirm'],
      ['DELETE', '/api/app/events/e1/note/photos/s1'],
    ]) {
      expect(isPmKeyDenied(m, p)).toBe(true);
      expect(requiredScope(m, p)).toBeNull();
    }
  });

  test('the other photo and outcome routes stay open to keys', () => {
    for (const [m, p] of [
      ['GET', '/api/app/events/e1/outcomes'],
      ['PATCH', '/api/app/events/e1/outcomes/o1'],
      ['POST', '/api/app/events/e1/outcomes/extract'],
      ['POST', '/api/app/events/e1/note/photos'],
      ['GET', '/api/app/events/e1/note/photos'],
    ]) {
      expect(isPmKeyDenied(m, p)).toBe(false);
    }
  });

  test('the confirm route is owned by a real file and route', () => {
    expect(PM_DENY_OWNER['POST events/*/outcomes/confirm']).toBe('app-events.outcomes.ts');
    expect(
      appRoutes.some(
        (r) => r.method === 'POST' && r.path === '/api/app/events/:id/outcomes/confirm',
      ),
    ).toBe(true);
    expect(
      appRoutes.some(
        (r) => r.method === 'DELETE' && r.path === '/api/app/events/:id/note/photos/:sourceId',
      ),
    ).toBe(true);
  });
});

describe('Meeting outcome confirm over HTTP', () => {
  test.each([
    ['POST', '/app/events/e1/outcomes/confirm'],
    ['DELETE', '/app/events/e1/note/photos/s1'],
  ])('refuses an API key on %s %s outright (session only)', async (method, path) => {
    const res = await call(method, path, { revision: 0 }, key);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Endpoint ini tidak bisa diakses dengan API key');
  });
});

describe('meeting recording routes are session only', () => {
  const recordings = [
    ['POST', '/app/events/e1/note/recordings'],
    ['GET', '/app/events/e1/note/recordings'],
    ['GET', '/app/events/e1/note/recordings/s1'],
    ['POST', '/app/events/e1/note/recordings/s1/transcribe'],
    ['DELETE', '/app/events/e1/note/recordings/s1'],
    // Live meeting recording ("Rekam rapat"): start, pieces, parts and finish.
    ['POST', '/app/events/e1/note/recordings/live'],
    ['PUT', '/app/events/e1/note/recordings/s1/live/pieces/0'],
    ['PUT', '/app/events/e1/note/recordings/s1/live/parts/0'],
    ['POST', '/app/events/e1/note/recordings/s1/live/finish'],
    // Playback and speakers: audio, who said what (contract item 8), names.
    ['GET', '/app/events/e1/note/recordings/s1/audio'],
    ['GET', '/app/events/e1/note/recordings/s1/speakers'],
    ['PUT', '/app/events/e1/note/recordings/s1/speakers'],
  ] as const;

  test.each(recordings)('%s %s is denied to every API key and has no scope', (method, path) => {
    expect(isPmKeyDenied(method, `/api${path}`)).toBe(true);
    expect(requiredScope(method, `/api${path}`)).toBeNull();
  });

  test.each(recordings)('refuses an API key on %s %s outright', async (method, path) => {
    const res = await call(method, path, {}, key);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Endpoint ini tidak bisa diakses dengan API key');
  });

  test('the deny pattern is owned by the recordings plugin', () => {
    expect(PM_DENY_OWNER['* events/*/note/recordings*']).toBe('app-events.recordings.ts');
  });
});
