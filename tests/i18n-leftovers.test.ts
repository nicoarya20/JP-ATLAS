/** Language leftovers from the English QA pass: exact output in 'en', unchanged Indonesian in 'id'. */
import { describe, expect, it } from 'bun:test';
import { monthLabel } from '../app/components/projects/gantt-dates';
import { NAMESPACES } from '../app/i18n';
import { longDayText } from '../app/i18n/format';
import { authErrorText } from '../app/lib/auth-error';
import { calendarTitle, dayName, weekdayHeads } from '../app/lib/events-calendar';
import { dayHeading, formatEventDay } from '../app/lib/events-format';
import { methodMeta } from '../app/lib/login-logs-api';
import { kindDisplayName } from '../app/lib/task-kind-label';
import { formatRelative, locationLabel } from '../app/lib/visits-format';

describe('events calendar labels', () => {
  it('keeps Indonesian and starts the week on Monday in both languages', () => {
    expect(weekdayHeads(1, 'id')).toEqual(['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']);
    expect(weekdayHeads(1, 'en')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(dayName('2026-12-02', 'id')).toBe('Rabu, 2 Desember 2026');
    expect(dayName('2026-12-02', 'en')).toBe('Wednesday, 2 December 2026');
    expect(calendarTitle('2026-12-02', 'bulan', 1, 'id')).toBe('Desember 2026');
    expect(calendarTitle('2026-12-02', 'bulan', 1, 'en')).toBe('December 2026');
    expect(calendarTitle('2026-12-02', 'minggu', 1, 'id')).toBe('30 Nov – 6 Des 2026');
    expect(calendarTitle('2026-12-02', 'minggu', 1, 'en')).toBe('30 Nov – 6 Dec 2026');
  });
});

describe('day text does not depend on the ICU version', () => {
  it('writes weekday, day and month with our own comma', () => {
    const d = new Date('2026-12-02T00:00:00Z');
    expect(longDayText(d, 'en', { timeZone: 'UTC', year: false })).toBe('Wednesday, 2 December');
    expect(longDayText(d, 'id', { timeZone: 'UTC', year: false })).toBe('Rabu, 2 Desember');
    expect(longDayText(d, 'en', { timeZone: 'UTC', year: true })).toBe(
      'Wednesday, 2 December 2026',
    );
  });

  it('dayHeading and formatEventDay use it', () => {
    expect(dayHeading('2026-12-02', '2026-12-02', 'en')).toBe('Today · Wednesday, 2 December');
    expect(dayHeading('2026-12-04', '2026-12-02', 'en')).toBe('Friday, 4 December');
    expect(dayHeading('2026-12-04', '2026-12-02', 'id')).toBe('Jumat, 4 Desember');
    expect(dayHeading('2027-01-01', '2026-12-02', 'en')).toBe('Friday, 1 January 2027');
    expect(formatEventDay('2026-12-02T03:00:00Z', 'Asia/Jakarta', 'en')).toBe(
      'Wednesday, 2 December 2026',
    );
  });
});

describe('formatRelative day phrases', () => {
  const NOW = Date.parse('2026-12-10T12:00:00Z');
  const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

  it('uses dictionary phrases for the near days and numbers beyond', () => {
    expect(formatRelative(ago(1), NOW, 'UTC', 'id')).toBe('kemarin');
    expect(formatRelative(ago(2), NOW, 'UTC', 'id')).toBe('kemarin lusa');
    expect(formatRelative(ago(-2), NOW, 'UTC', 'id')).toBe('lusa');
    expect(formatRelative(ago(2), NOW, 'UTC', 'en')).toBe('2 days ago');
    expect(formatRelative(ago(-1), NOW, 'UTC', 'en')).toBe('tomorrow');
    expect(formatRelative(ago(5), NOW, 'UTC', 'id')).toBe('5 hari yang lalu');
    expect(formatRelative(ago(5), NOW, 'UTC', 'en')).toBe('5 days ago');
  });
});

describe('small leftovers', () => {
  it('translates "Lokal" in the sign-in location', () => {
    const row = { country: null, city: null, ip: '127.0.0.1' };
    expect(locationLabel(row, 'id')).toBe('Lokal');
    expect(locationLabel(row, 'en')).toBe('Local');
  });

  it('writes the month label of the Gantt in the page language', () => {
    expect(monthLabel({ year: 2026, month: 9 })).toBe('Sep 2026');
    expect(monthLabel({ year: 2026, month: 12 }, 'id')).toBe('Des 2026');
    expect(monthLabel({ year: 2026, month: 12 }, 'en')).toBe('Dec 2026');
    expect(monthLabel({ year: 2026, month: 9 }, 'en')).toBe('Sep 2026');
  });

  it('translates only the built-in task types', () => {
    const task = { name: 'Tugas', baseKind: 'task' };
    expect(kindDisplayName(task)).toBe('Tugas');
    expect(kindDisplayName(task, 'en')).toBe('Task');
    expect(kindDisplayName({ name: 'Ide', baseKind: 'idea' }, 'en')).toBe('Idea');
    expect(kindDisplayName({ name: 'Bug', baseKind: 'issue' }, 'en')).toBe('Bug');
    // A user's own type, even one that reuses a built-in name on another base kind, is untouched.
    expect(kindDisplayName({ name: 'Rilis', baseKind: 'task' }, 'en')).toBe('Rilis');
    expect(kindDisplayName({ name: 'Tugas', baseKind: 'issue' }, 'en')).toBe('Tugas');
  });

  it('agrees the verb of the Ask Data answer with the number done', () => {
    const ask = NAMESPACES.home.en.server.ask;
    expect(ask.behind('Alpha', 1, 4, null)).toContain('only 1 of 4 tasks is done');
    expect(ask.behind('Alpha', 2, 4, null)).toContain('only 2 of 4 tasks are done');
    expect(ask.behind('Alpha', 0, 1, null)).toContain('only 0 of 1 task are done');
    expect(NAMESPACES.home.id.server.ask.behind('Alpha', 1, 4, null)).toContain(
      'baru 1 dari 4 tugas selesai',
    );
  });

  it('shows a friendly text for "Session is not fresh" and keeps other messages', () => {
    expect(authErrorText({ message: 'Session is not fresh', code: 'X' }, 'f')).toBe(
      NAMESPACES.security.id.common.sessionNotFresh,
    );
    expect(authErrorText({ code: 'SESSION_NOT_FRESH' }, 'f')).toBe(
      'Demi keamanan, masuk ulang dulu untuk mengelola perangkat.',
    );
    expect(NAMESPACES.security.en.common.sessionNotFresh).toBe(
      'For your security, sign in again to manage devices.',
    );
    expect(authErrorText({ message: 'Nope' }, 'f')).toBe('Nope');
    expect(authErrorText({}, 'f')).toBe('f');
  });

  it('labels the provider callback sign-in method', () => {
    expect(methodMeta('callback', 'id').label).toBe('Masuk lewat penyedia');
    expect(methodMeta('callback', 'en').label).toBe('Provider sign-in');
  });
});
