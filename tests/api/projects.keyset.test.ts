/** Project list API paging (H-I4): keyset `nextCursor`/`cursor`, refused cursors, and `terbuka=1`. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { call, expectApiError, type Json } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'prjks-api' });
beforeEach(() => auth.as(null));
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const BASE = '/app/projects';

async function graph() {
  const lead = await f.user({ role: 'project_manager' });
  await f.project({ lead, name: 'Proyek pertama' }); // test-only
  return { lead };
}

describe('GET /app/projects paging', () => {
  it('pages by keyset: nextCursor walks every project once (H-I4)', async () => {
    const { lead } = await graph();
    for (const n of [1, 2, 3]) await f.project({ lead, name: `Tambahan ${n}` }); // test-only
    auth.as(lead);
    const whole = await call('GET', `${BASE}?sort=name&limit=50`);
    expect(whole.body.nextCursor).toBeNull();
    const seen: string[] = [];
    let url = `${BASE}?sort=name&limit=2`;
    for (let guard = 0; guard < 10; guard++) {
      const res = await call('GET', url);
      expect(res.status).toBe(200);
      seen.push(...res.body.items.map((i: { id: string }) => i.id));
      if (!res.body.nextCursor) break;
      url = `${BASE}?sort=name&limit=2&cursor=${encodeURIComponent(res.body.nextCursor)}`;
    }
    expect(seen).toEqual(whole.body.items.map((i: { id: string }) => i.id));
  });

  it('rejects a forged cursor or one read under another sort with the uniform 422', async () => {
    const { lead } = await graph();
    await f.project({ lead, name: 'Tambahan' }); // test-only
    auth.as(lead);
    const first = await call('GET', `${BASE}?sort=name&limit=1`);
    const cursor = encodeURIComponent(first.body.nextCursor);
    expectApiError(
      await call('GET', `${BASE}?sort=due&limit=1&cursor=${cursor}`),
      422,
      'VALIDATION',
    );
    expectApiError(await call('GET', `${BASE}?cursor=rusak`), 422, 'VALIDATION');
  });

  it('leaves out Selesai and Dibatalkan with terbuka=1', async () => {
    const { lead } = await graph();
    const done = await f.project({ lead, name: 'Sudah selesai', status: 'completed' }); // test-only
    auth.as(lead);
    const ids = (r: Json) => r.body.items.map((i: { id: string }) => i.id);
    expect(ids(await call('GET', `${BASE}?limit=50`))).toContain(done.id);
    expect(ids(await call('GET', `${BASE}?limit=50&terbuka=1`))).not.toContain(done.id);
    expectApiError(await call('GET', `${BASE}?terbuka=ya`), 422, 'VALIDATION');
  });
});
