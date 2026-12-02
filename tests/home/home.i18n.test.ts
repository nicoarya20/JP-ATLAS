/** The Beranda in both languages: server-composed briefing, Ask Data, activity and date line follow the reader. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { activitySentence, whoLabel } from '../../server/home/home.activity';
import { composeAsk } from '../../server/home/home.ask';
import { dayLabelOf } from '../../server/home/home.done.query';
import { homeNow } from '../../server/home/home.now';
import { getHome } from '../../server/home/home.service';
import { composeBriefing } from '../../server/home/home.summary';
import { call, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import { type HomeWorld, NOW, principalOf, seedHomeWorld } from './home.world';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'hi18n' });
afterAll(() => cleaner.flushAll());
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
});

let w: HomeWorld;
beforeAll(async () => {
  w = await seedHomeWorld(f, cleaner);
});

const BASE = {
  overdueTotal: 2,
  oldestOverdue: { title: 'Bayar DP', days: 3 },
  awaitingReviewTotal: 1,
  todayTasks: 3,
  todayEvents: 1,
  attention: { name: 'Hajatan', condition: 'off_track' as const, reason: null },
  readyToClose: { name: 'Dapur', others: 1 },
};

describe('briefing', () => {
  it('reads in Indonesian by default, word for word', () => {
    expect(composeBriefing(BASE)).toEqual([
      'Ada 2 tugas yang terlambat, paling lama "Bayar DP" (lewat 3 hari).',
      '1 tugas menunggu pemeriksaan Anda.',
      'Hari ini ada 3 tugas dan 1 acara.',
      'Proyek "Hajatan" terlambat.',
      'Semua tugas proyek "Dapur" dan 1 proyek lain sudah selesai — tandai proyeknya Selesai.',
    ]);
  });

  it('reads in English for an English reader', () => {
    expect(composeBriefing(BASE, 'en')).toEqual([
      '2 tasks are overdue, the longest being "Bayar DP" (3 days past its due date).',
      '1 task is waiting for your review.',
      'Today you have 3 tasks and 1 event.',
      'Project "Hajatan" is late.',
      'All tasks in project "Dapur" and 1 other project are done. Mark the project as Completed.',
    ]);
    expect(
      composeBriefing(
        {
          ...BASE,
          overdueTotal: 0,
          awaitingReviewTotal: 0,
          todayTasks: 0,
          todayEvents: 0,
          attention: null,
          readyToClose: null,
        },
        'en',
      ),
    ).toEqual(['Nothing urgent today.']);
  });
});

describe('Ask Data', () => {
  it('answers in the reader language', () => {
    const input = { projects: [], overdue: null, busiest: [], today: '2026-10-07' as const };
    expect(composeAsk(input).map((a) => a.question)).toEqual([
      'Proyek mana yang tertinggal?',
      'Tugas apa yang paling lama tertunda?',
      'Siapa paling banyak tugas?',
    ]);
    const en = composeAsk(input, 'en');
    expect(en.map((a) => a.question)).toEqual([
      'Which project is falling behind?',
      'Which task has been overdue the longest?',
      'Who has the most tasks?',
    ]);
    expect(en[1]?.answer).toBe('No tasks are overdue. Everything is on schedule.');
  });
});

describe('activity, done and the date line', () => {
  it('writes the activity sentence and the actor in the reader language', () => {
    expect(activitySentence('created', 'Anda', 'Cat dinding')).toBe(
      'Anda membuat tugas "Cat dinding"',
    );
    expect(activitySentence('created', 'You', 'Cat dinding', 'en')).toBe(
      'You created task "Cat dinding"',
    );
    expect(activitySentence('unknown_action', 'Rina', 'X', 'en')).toBe('Rina updated "X"');
    expect(whoLabel('u1', 'u1', null, null)).toBe('Anda');
    expect(whoLabel('u1', 'u1', null, null, 'en')).toBe('You');
    expect(whoLabel('u1', null, null, null, 'en')).toBe('Former member');
  });

  it('labels the day of a finished task', () => {
    expect(dayLabelOf('2026-10-07', '2026-10-07')).toBe('hari ini');
    expect(dayLabelOf('2026-10-06', '2026-10-07', 'en')).toBe('yesterday');
    expect(dayLabelOf('2026-10-05', '2026-10-07', 'en')).toBe('Monday');
    expect(dayLabelOf('2026-10-05', '2026-10-07')).toBe('Senin');
  });

  it('formats the date line and the clock in the reader language', () => {
    const id = homeNow(NOW, 'Asia/Jakarta');
    expect(id).toMatchObject({
      dateLabel: 'Rabu, 7 Oktober 2026',
      timeLabel: '10.00',
      greeting: 'pagi',
    });
    const en = homeNow(NOW, 'Asia/Jakarta', 'en');
    expect(en.dateLabel).toContain('Wednesday');
    expect(en.dateLabel).toContain('7 October 2026');
    expect(en.timeLabel).toBe('10:00');
  });
});

describe('getHome and GET /app/home', () => {
  it('composes the whole page in English when asked', async () => {
    const home = await getHome(principalOf(w.me), NOW, undefined, 'en');
    if (!home.briefing.ok || !home.ask.ok) throw new Error('sections failed');
    const lines = home.briefing.data.lines;
    expect(lines.slice(0, 2)).toEqual([
      '1 task is overdue: "Bayar DP" is 2 days past its due date.',
      'Today you have 3 tasks.',
    ]);
    // The reason after the colon comes from the project metrics (written by the Projects area).
    expect(lines[2]).toStartWith(`Project "${w.projects.hajatan.name}" needs attention`);
    expect(home.briefing.data.updatedLabel).toBe('10:00');
    expect(home.ask.data[0]?.question).toBe('Which project is falling behind?');
  });

  it('follows the language of the request (profile, else the language cookie)', async () => {
    auth.as(w.me);
    const read = async (headers: HeadersInit = {}) =>
      (await call('GET', '/app/home', undefined, headers)).body.briefing.data.lines[0] as string;
    expect(await read()).toMatch(/^Ada \d+ tugas yang terlambat/);
    expect(await read({ cookie: 'mk-locale=en' })).toMatch(/tasks? (is|are) overdue/);
  });
});
