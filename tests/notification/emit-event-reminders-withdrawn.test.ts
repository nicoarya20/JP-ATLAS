/**
 * H-D3i: an `event_reminder` card ("dimulai sebentar lagi") must leave "Kabar terbaru" once the
 * meeting is called off or moved to the Trash, and a restore must not bring it back. The cards are
 * produced by the real reminder tick and read back through `listInbox`, the list the user sees.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import type { Principal } from '../../server/access/types';
import { runReminderTick } from '../../server/event/events.reminders';
import { cancelEvent, createEvent } from '../../server/event/events.service';
import { restoreEvent, trashEvent } from '../../server/event/events.trash';
import { listInbox, markRead } from '../../server/notification/notification.query';
import { toPrincipal } from '../../server/project/membership.query';
import { createEventFactory } from '../event/factory.event';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evtwd' });
const events = createEventFactory({ tag: 'evtwd-e', now: () => ATLAS_NOW });
afterEach(() => events.flush());
afterAll(async () => {
  await events.flush();
  await cleaner.flushAll();
});

const MS_PER_MIN = 60_000;
const MIN_PER_DAY = 1440;
const at = (min: number) => new Date(ATLAS_NOW.getTime() + min * MS_PER_MIN);
const as = (u: TestUser): Principal => toPrincipal({ user: u, role: u.role });

let organiser: TestUser;
let guest: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    organiser = await f.user({ role: 'project_manager' });
    guest = await f.user();
    project = await f.project({ lead: organiser, members: [[guest, 'member']] });
  });
});

/**
 * A meeting starting a day after ATLAS_NOW, so the tick at ATLAS_NOW sends its "a day before" card.
 * Only the guest is checked: the organiser created it, so `notify()` treats them like everyone else
 * for a reminder, but their cards are not what these tests are about.
 */
async function remindedEvent(title: string): Promise<string> {
  const r = await createEvent(as(organiser), {
    title, // test-only
    startsAt: at(MIN_PER_DAY).toISOString(),
    endsAt: at(MIN_PER_DAY + 60).toISOString(),
    projectId: project.id,
    participantIds: [guest.id],
  });
  if (!r.ok) throw new Error(`createEvent refused with ${r.code}`);
  const id = events.track(r.event.id);
  await runReminderTick(ATLAS_NOW);
  return id;
}

/** The guest's news-lane cards for one event, as `kind` strings, from the list the Inbox renders. */
async function newsKinds(eventId: string): Promise<string[]> {
  const res = await listInbox(as(guest), { lane: 'info', limit: 50 }, ATLAS_NOW);
  if (!res.ok) throw new Error(`listInbox refused with ${res.code}`);
  return res.items
    .filter((c) => c.ref.type === 'event' && c.ref.id === eventId)
    .map((c) => c.kind)
    .sort();
}

async function reminderCardId(eventId: string): Promise<string> {
  const res = await listInbox(as(guest), { lane: 'info', limit: 50 }, ATLAS_NOW);
  if (!res.ok) throw new Error(`listInbox refused with ${res.code}`);
  const card = res.items.find((c) => c.ref.id === eventId && c.kind === 'event_reminder');
  if (!card) throw new Error('no reminder card');
  return card.id;
}

describe('withdrawing event reminder cards', () => {
  it('the tick puts a reminder card in "Kabar terbaru" to begin with', async () => {
    const id = await remindedEvent('Rapat anggaran');
    expect(await newsKinds(id)).toEqual(['event_invited', 'event_reminder']);
  });

  it('cancelling removes the unread reminder card and still sends the cancellation card', async () => {
    const id = await remindedEvent('Rapat dibatalkan');
    const r = await cancelEvent(as(organiser), id, 'Narasumber berhalangan', ATLAS_NOW);
    expect(r.ok).toBe(true);
    expect(await newsKinds(id)).toEqual(['event_canceled', 'event_invited']);
  });

  it('moving the event to the Trash removes the unread reminder card', async () => {
    const id = await remindedEvent('Rapat dihapus');
    const r = await trashEvent(as(organiser), id, ATLAS_NOW);
    expect(r.ok).toBe(true);
    expect(await newsKinds(id)).not.toContain('event_reminder');
  });

  it('restoring the event from the Trash does not bring the old reminder back', async () => {
    const id = await remindedEvent('Rapat dipulihkan');
    expect((await trashEvent(as(organiser), id, ATLAS_NOW)).ok).toBe(true);
    expect((await restoreEvent(as(organiser), id, ATLAS_NOW)).ok).toBe(true);
    expect(await newsKinds(id)).toEqual(['event_invited']);
    // The slot's claim survived the Trash, so the next tick does not send the same reminder again.
    await runReminderTick(ATLAS_NOW);
    expect(await newsKinds(id)).toEqual(['event_invited']);
  });

  it('keeps a reminder card the guest already read, as history', async () => {
    const id = await remindedEvent('Rapat sudah dibaca');
    expect(await markRead(as(guest), await reminderCardId(id))).toBe(true);
    await cancelEvent(as(organiser), id, 'Jadwal bentrok', ATLAS_NOW);
    expect(await newsKinds(id)).toEqual(['event_canceled', 'event_invited', 'event_reminder']);
  });

  it('leaves the reminder cards of other events alone', async () => {
    const kept = await remindedEvent('Rapat tetap jalan');
    const gone = await remindedEvent('Rapat lain batal');
    await cancelEvent(as(organiser), gone, 'Batal', ATLAS_NOW);
    expect(await newsKinds(kept)).toEqual(['event_invited', 'event_reminder']);
  });
});
