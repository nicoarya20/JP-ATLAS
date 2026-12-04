/** The Inbox in both languages: card sentences are written for the READER, and the page copy follows the language. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { inboxNavBadge } from '../../app/components/inbox/bell.view';
import { rescheduleProblems } from '../../app/components/inbox/overdue.view';
import { contextLine, detailLines, groupInbox, relativeTime } from '../../app/lib/inbox-view';
import { db } from '../../server/db';
import { notification } from '../../server/db/schema';
import { cardButton, cardSentence } from '../../server/notification/notification.catalog';
import { call, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';
import { CLOCK, eventCard, leaveRecordedCard, minutesAgo, taskCard } from './inbox-fixtures';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'inboxi18n' });

let reader: TestUser;
let actor: TestUser;
let project: TestProject;
beforeAll(async () => {
  await cleaner.shared(async () => {
    reader = await f.user();
    actor = await f.user({ name: 'Dodi Uji' });
    project = await f.project({
      lead: actor,
      members: [
        [reader, 'member'],
        [actor, 'manager'],
      ],
    });
  });
});
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});
afterEach(async () => {
  await db.delete(notification).where(eq(notification.recipientId, reader.id));
  await cleaner.flushTest();
});
afterAll(() => cleaner.flushAll());

async function card(
  kind: string,
  payload: Record<string, unknown>,
  refType: 'task' | 'leave' = 'task',
) {
  await db.insert(notification).values({
    recipientId: reader.id,
    actorId: actor.id,
    projectId: project.id,
    lane: 'info',
    kind,
    refType,
    refId: `inboxi18n-${crypto.randomUUID()}`,
    dedupeKey: `inboxi18n:${crypto.randomUUID()}`,
    payload, // test-only
  });
}

const sentenceOf = async (headers: HeadersInit = {}) => {
  const res = await call('GET', '/app/inbox?lane=info', undefined, headers);
  return res.body.items[0] as { sentence: string; button: string };
};

describe('notification sentences (server)', () => {
  it('writes the catalog in the language asked, Indonesian by default', () => {
    expect(cardSentence('task_assigned', { actor: 'Dodi', number: 14 })).toBe(
      'Dodi menunjuk Anda mengerjakan #14',
    );
    expect(cardSentence('task_assigned', { actor: 'Dodi', number: 14 }, 'en')).toBe(
      'Dodi assigned you #14',
    );
    expect(cardSentence('task_commented', { actor: 'Rina', number: 12, count: 5 }, 'en')).toBe(
      '5 new comments on #12',
    );
    expect(cardSentence('task_overdue', { number: 3 }, 'en')).toBe('#3 is past its due date');
    expect(cardButton('event_canceled', 'en')).toBe('View event');
    expect(cardButton('event_canceled')).toBe('Lihat acara');
    expect(cardSentence('event_transcript_ready', { title: 'Sync' }, 'en')).toBe(
      'The meeting transcript for Sync is ready',
    );
    expect(cardButton('event_transcript_ready', 'en')).toBe('Open notes');
    expect(cardButton('event_transcript_ready')).toBe('Buka notulen');
  });

  it('renders the same stored card in the READER language, not the actor one', async () => {
    await card('task_commented', { title: 'Cek lemari', number: 14 });
    auth.as(reader);
    expect(await sentenceOf()).toMatchObject({
      sentence: 'Dodi Uji menulis komentar di #14',
      button: 'Lihat',
    });
    expect(await sentenceOf({ cookie: 'mk-locale=en' })).toMatchObject({
      sentence: 'Dodi Uji commented on #14',
      button: 'View',
    });
  });

  it('translates the leave outcome inside the sentence', async () => {
    await card(
      'leave_recorded',
      { change: 'cleared', startDate: '2026-10-14', endDate: '2026-10-16' },
      'leave',
    );
    auth.as(reader);
    expect((await sentenceOf()).sentence).toBe('Cuti Anda diakhiri oleh Dodi Uji');
    expect((await sentenceOf({ cookie: 'mk-locale=en' })).sentence).toBe(
      'Your leave was ended by Dodi Uji',
    );
  });

  it('answers a bad cursor in the language of the request', async () => {
    auth.as(reader);
    const id = await call('GET', '/app/inbox?cursor=zzz');
    const en = await call('GET', '/app/inbox?cursor=zzz', undefined, { cookie: 'mk-locale=en' });
    expect(id.body.code).toBe('BAD_CURSOR');
    expect(id.body.error).toStartWith('Halaman Kotak masuk');
    expect(en.body.error).toStartWith('The Inbox page was not recognized');
  });
});

describe('page copy (client view helpers)', () => {
  const en = { ...CLOCK, locale: 'en' as const };

  it('keeps Indonesian text unchanged without a locale', () => {
    expect(relativeTime(minutesAgo(10), 'today', CLOCK)).toBe('10 menit lalu');
    expect(relativeTime('2026-10-19T02:40:00Z', 'yesterday', CLOCK)).toBe('Kemarin 09.40');
    expect(groupInbox([taskCard({ group: 'older' })]).map((s) => s.heading)).toEqual([
      'Lebih lama',
    ]);
    expect(inboxNavBadge({ action: 2, infoUnread: 0 }).tooltip).toBe('2 hal perlu Anda tanggapi.');
  });

  it('writes relative times, headings and detail lines in English', () => {
    expect(relativeTime(minutesAgo(0), 'today', en)).toBe('Just now');
    expect(relativeTime(minutesAgo(1), 'today', en)).toBe('1 minute ago');
    expect(relativeTime(minutesAgo(10), 'today', en)).toBe('10 minutes ago');
    expect(relativeTime(minutesAgo(3 * 60 + 40), 'today', en)).toBe('3 hours ago');
    expect(relativeTime('2026-10-19T02:40:00Z', 'yesterday', en)).toBe('Yesterday 09:40');
    expect(relativeTime('2026-10-15T07:15:00Z', 'older', en)).toBe('15 Oct 14:15');
    expect(groupInbox([taskCard({ group: 'older' })], 'en').map((s) => s.heading)).toEqual([
      'Earlier',
    ]);
    expect(detailLines(leaveRecordedCard(), en)).toEqual(['14–16 Oct 2026 · 3 days']);
    expect(detailLines(eventCard(), en)[1]).toMatch(/ · 15:00$/);
    expect(contextLine(taskCard({ payload: { projectName: 'Atlas' } }), en)).toContain('Atlas · ');
  });

  it('writes the bell tooltips and the reschedule checks in English', () => {
    expect(inboxNavBadge({ action: 1, infoUnread: 0 }, 'en').tooltip).toBe(
      '1 item needs your response.',
    );
    expect(inboxNavBadge({ action: 0, infoUnread: 3 }, 'en').tooltip).toBe('3 unread updates.');
    expect(rescheduleProblems({ dueDate: null, reason: '' }, '2026-10-20', 'en')).toEqual({
      dueDate: 'Choose a new due date first.',
      reason: 'Write the reason so the team understands.',
    });
  });
});
