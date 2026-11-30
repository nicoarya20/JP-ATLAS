/** Retention sweep of raw meeting photos, and how the photo rows name their uploader. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { db } from '../../server/db';
import { eventNoteSource, profile } from '../../server/db/schema';
import { listSources } from '../../server/event/note-sources.repo';
import { SWEEP_RETRY_DELAY_MS, sweepNoteSources } from '../../server/event/note-sources.sweep';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { createEventFactory } from './factory.event';
import { installFakeStorage } from './support.note-sources';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evsw' });
const events = createEventFactory({ tag: 'evsw-t', now: () => new Date() });
const fake = installFakeStorage();
const made: string[] = [];
const DAY = 86_400_000;

let host: TestUser;
beforeAll(async () => {
  await cleaner.shared(async () => {
    host = await f.user();
  });
});
beforeEach(() => {
  fake.objects.clear();
  fake.failDelete = false;
});
afterEach(async () => {
  if (made.length) await db.delete(eventNoteSource).where(inArray(eventNoteSource.id, made));
  made.length = 0;
  await events.flush();
});
afterAll(async () => {
  fake.restore();
  await cleaner.flushAll();
});

async function source(eventId: string | null, key: string, dueInDays: number) {
  fake.objects.set(key, new Uint8Array([1]));
  const [row] = await db
    .insert(eventNoteSource)
    .values({
      eventId,
      kind: 'photo',
      status: 'done',
      storageKey: key,
      mime: 'image/png',
      byteSize: 1,
      transcript: 'Teks',
      uploadedBy: host.id,
      deleteRawAfter: new Date(Date.now() + dueInDays * DAY),
    })
    .returning();
  made.push((row as { id: string }).id);
  return row as { id: string };
}
const load = async (id: string) =>
  (await db.select().from(eventNoteSource).where(eq(eventNoteSource.id, id)))[0];

describe('sweepNoteSources', () => {
  it('deletes an expired raw photo, nulls the key and keeps the transcript', async () => {
    const e = await events.event({ creator: host, project: null });
    const old = await source(e.id, `events/${e.id}/u/old.png`, -1);
    const fresh = await source(e.id, `events/${e.id}/u/new.png`, 5);
    const r = await sweepNoteSources(new Date());
    expect(r.rawDeleted).toBeGreaterThanOrEqual(1);
    expect((await load(old.id))?.storageKey).toBeNull();
    expect((await load(old.id))?.transcript).toBe('Teks');
    expect(fake.objects.has(`events/${e.id}/u/old.png`)).toBe(false);
    expect((await load(fresh.id))?.storageKey).toBe(`events/${e.id}/u/new.png`);
    expect(fake.objects.has(`events/${e.id}/u/new.png`)).toBe(true);
  });

  it('removes the row and object of an orphan whose event is gone', async () => {
    const orphan = await source(null, 'events/gone/u/o.png', 5);
    await sweepNoteSources(new Date());
    expect(await load(orphan.id)).toBeUndefined();
    expect(fake.objects.has('events/gone/u/o.png')).toBe(false);
  });

  it('keeps the row for a retry when the object cannot be deleted', async () => {
    const e = await events.event({ creator: host, project: null });
    const old = await source(e.id, `events/${e.id}/u/stuck.png`, -1);
    const orphan = await source(null, 'events/gone/u/stuck.png', 5);
    fake.failDelete = true;
    const r = await sweepNoteSources(new Date());
    expect(r.failed).toBeGreaterThanOrEqual(2);
    expect((await load(old.id))?.storageKey).toBe(`events/${e.id}/u/stuck.png`);
    expect(await load(orphan.id)).toBeDefined();
    fake.failDelete = false;
    await sweepNoteSources(new Date(Date.now() + SWEEP_RETRY_DELAY_MS + 1000));
    expect((await load(old.id))?.storageKey).toBeNull();
    expect(await load(orphan.id)).toBeUndefined();
  });

  it('moves a failed row behind newer ones instead of retrying it first', async () => {
    const e = await events.event({ creator: host, project: null });
    const failing = await source(e.id, `events/${e.id}/u/fail.png`, -3);
    fake.failDelete = true;
    const now = new Date();
    await sweepNoteSources(now);
    const moved = (await load(failing.id))?.deleteRawAfter.getTime() ?? 0;
    expect(moved).toBe(now.getTime() + SWEEP_RETRY_DELAY_MS);
    fake.failDelete = false;
    const newer = await source(e.id, `events/${e.id}/u/newer.png`, -1);
    await sweepNoteSources(new Date());
    expect((await load(newer.id))?.storageKey).toBeNull();
    expect((await load(failing.id))?.storageKey).toBe(`events/${e.id}/u/fail.png`);
  });
});

describe('listSources', () => {
  it('names the uploader by display name, like every other people list', async () => {
    const e = await events.event({ creator: host, project: null });
    await source(e.id, `events/${e.id}/u/name.png`, 5);
    await db.insert(profile).values({ userId: host.id, displayName: 'Nama Tampilan' }); // test-only
    try {
      const [row] = await listSources(e.id);
      expect(row?.uploaderName).toBe('Nama Tampilan');
    } finally {
      await db.delete(profile).where(eq(profile.userId, host.id));
    }
  });
});
