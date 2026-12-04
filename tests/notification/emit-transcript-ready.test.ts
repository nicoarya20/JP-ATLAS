/** The "transcript ready" card (record-anywhere): sent to the uploader when a live recording ends `done`. */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '../../server/db';
import { eventNoteSource, notification } from '../../server/db/schema';
import { announceTranscriptReady } from '../../server/event/note-live.announce';
import type { Access } from '../../server/event/note-sources.access';
import { listInbox } from '../../server/notification/notification.query';
import { toPrincipal } from '../../server/project/membership.query';
import { createEventFactory } from '../event/factory.event';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'transready' });
const events = createEventFactory({ tag: 'transready-e', now: () => ATLAS_NOW });
const ONE_DAY_MS = 86_400_000;
let uploader: TestUser;
let eventId: string;

beforeAll(async () => {
  await cleaner.shared(async () => {
    uploader = await f.user();
  });
});
afterEach(async () => {
  await db.delete(notification).where(eq(notification.refId, eventId));
  await events.flush();
});
afterAll(async () => {
  await events.flush();
  await cleaner.flushAll();
});

const principal = () => toPrincipal({ user: uploader, role: uploader.role });

/** An audio source row of the event in the given status, and the Access the finish job holds. */
async function liveSource(status: 'done' | 'failed') {
  const ev = await events.event({ creator: uploader, title: 'Rapat kickoff' }); // test-only
  eventId = ev.id;
  const [row] = await db
    .insert(eventNoteSource)
    .values({
      eventId,
      kind: 'audio',
      origin: 'live',
      status,
      storageKey: `transready/${crypto.randomUUID()}`, // test-only
      mime: 'audio/webm',
      byteSize: 1,
      transcript: status === 'done' ? 'Teks' : null,
      uploadedBy: uploader.id,
      consentConfirmedBy: uploader.id,
      consentConfirmedAt: ATLAS_NOW,
      errorCode: status === 'failed' ? 'transcription_failed' : null, // test-only
      deleteRawAfter: new Date(ATLAS_NOW.getTime() + ONE_DAY_MS), // test-only
    })
    .returning({ id: eventNoteSource.id });
  const access = { row: { id: eventId }, principal: principal() } as unknown as Access;
  return { sourceId: row.id, access };
}

const cards = () => db.select().from(notification).where(eq(notification.refId, eventId));

describe('announceTranscriptReady', () => {
  it('sends the uploader an info card with no actor, linking to the notes page', async () => {
    const { sourceId, access } = await liveSource('done');
    await announceTranscriptReady(access, sourceId);

    const rows = await cards();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'event_transcript_ready',
      lane: 'info',
      recipientId: uploader.id,
      actorId: null,
      refType: 'event',
    });
    expect(rows[0].dedupeKey).toContain(sourceId);
    const list = await listInbox(principal(), { lane: 'info' }, ATLAS_NOW);
    if (!list.ok) throw new Error(`listInbox refused with ${list.code}`);
    const card = list.items.find((c) => c.ref.id === eventId);
    expect(card?.href).toBe(`/app/events/${eventId}/notes?langkah=teks`);
    expect(card?.sentence).toBe('Transkrip rapat Rapat kickoff sudah siap');
    expect(card?.button).toBe('Buka notulen');
  });

  it('sends one card per recording even when announced twice', async () => {
    const { sourceId, access } = await liveSource('done');
    await announceTranscriptReady(access, sourceId);
    await announceTranscriptReady(access, sourceId);
    expect(await cards()).toHaveLength(1);
  });

  it('sends nothing when the recording failed', async () => {
    const { sourceId, access } = await liveSource('failed');
    await announceTranscriptReady(access, sourceId);
    expect(await cards()).toHaveLength(0);
  });
});
