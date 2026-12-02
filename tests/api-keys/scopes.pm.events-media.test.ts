/** The recording audio and speaker-name routes are session only, like the other recording routes. */
import { describe, expect, test } from 'bun:test';
import { Elysia } from 'elysia';
import { appApi } from '../../server/api/app';
import { requiredScope } from '../../server/api-keys/scopes';
import { isPmKeyDenied } from '../../server/api-keys/scopes.pm';
import { API_KEY_PREFIX } from '../../server/auth';
import { call } from '../support/api';

const key = { 'x-api-key': `${API_KEY_PREFIX}not-a-real-key` }; // test-only
const media = [
  ['GET', '/app/events/e1/note/recordings/s1/audio'],
  ['PUT', '/app/events/e1/note/recordings/s1/speakers'],
] as const;

describe('recording media routes are session only', () => {
  test.each(media)('%s %s is denied to every API key and has no scope', (method, path) => {
    expect(isPmKeyDenied(method, `/api${path}`)).toBe(true);
    expect(requiredScope(method, `/api${path}`)).toBeNull();
  });

  test.each(media)('refuses an API key on %s %s outright', async (method, path) => {
    const res = await call(method, path, {}, key);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Endpoint ini tidak bisa diakses dengan API key');
  });

  test('both routes are mounted under /api/app', () => {
    const paths = new Elysia({ prefix: '/api' })
      .use(appApi)
      .routes.map((r) => `${r.method} ${r.path}`);
    expect(paths).toContain('GET /api/app/events/:id/note/recordings/:sourceId/audio');
    expect(paths).toContain('PUT /api/app/events/:id/note/recordings/:sourceId/speakers');
  });
});
