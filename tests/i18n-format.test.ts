/** Locale-aware shared formatting: relative time, due notes, dates, status labels, error pages, assistant text. */
import { describe, expect, test } from 'bun:test';
import {
  formatResetAt,
  quotaMessage,
  usageText,
} from '../app/components/assistant/assistant-format';
import { describeDue, dueNote, formatCalendarDate } from '../app/components/ui/DateText';
import { dayjsLocale, plural } from '../app/i18n/format';
import { describeError } from '../app/lib/error-page';
import { pmLabels, TASK_STATUS_LABELS } from '../app/lib/pm-labels';
import { formatDateMinute, formatRecent } from '../app/lib/time-format';
import {
  countryName,
  deviceLabel,
  formatDateTime,
  formatRelative,
  locationLabel,
} from '../app/lib/visits-format';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const HOUR = 3_600_000;

describe('formatRelative', () => {
  test('Indonesian is unchanged', () => {
    expect(formatRelative(ago(22 * HOUR), NOW)).toBe('22 jam yang lalu');
    expect(formatRelative(ago(5 * 60_000), NOW)).toBe('5 menit yang lalu');
    expect(formatRelative(ago(10_000), NOW)).toBe('baru saja');
    expect(formatRelative(ago(24 * HOUR), NOW)).toBe('kemarin');
  });

  test('English reads naturally', () => {
    expect(formatRelative(ago(22 * HOUR), NOW, 'UTC', 'en')).toBe('22 hours ago');
    expect(formatRelative(ago(5 * 60_000), NOW, 'UTC', 'en')).toBe('5 minutes ago');
    expect(formatRelative(ago(10_000), NOW, 'UTC', 'en')).toBe('just now');
    expect(formatRelative(ago(24 * HOUR), NOW, 'UTC', 'en')).toBe('yesterday');
    expect(formatRelative(ago(3 * 24 * HOUR), NOW, 'UTC', 'en')).toBe('3 days ago');
  });

  test('an older instant falls back to a dated text in the language', () => {
    const old = ago(60 * 24 * HOUR);
    expect(formatRelative(old, NOW, 'UTC', 'en')).toContain('Oct');
    expect(formatRelative(old, NOW, 'UTC', 'id')).toContain('Okt');
  });

  test('a malformed date prints a dash in both languages', () => {
    expect(formatRelative('nope', NOW, 'UTC', 'en')).toBe('—');
  });
});

describe('dates', () => {
  test('calendar date follows the language', () => {
    expect(formatCalendarDate('2026-10-31')).toBe('31 Okt 2026');
    expect(formatCalendarDate('2026-10-31', 'en')).toBe('31 Oct 2026');
  });

  test('date and minute follow the language', () => {
    expect(formatDateMinute('2026-10-19T10:17:00Z', 'UTC')).toBe('19 Okt 2026, 10.17');
    expect(formatDateMinute('2026-10-19T10:17:00Z', 'UTC', 'en')).toBe('19 Oct 2026, 10:17');
  });

  test('a recent feed row is relative in English too', () => {
    expect(formatRecent(ago(2 * HOUR), NOW, 'UTC', 'en')).toBe('2 hours ago');
  });

  test('date and time with seconds', () => {
    expect(formatDateTime('2026-09-13T08:25:48Z', 'UTC', 'en')).toBe('13 Sep 2026, 08:25:48');
  });
});

describe('due notes', () => {
  test('Indonesian wording is unchanged', () => {
    expect(describeDue('2026-10-31', '2026-10-29').text).toBe('31 Okt 2026 · 2 hari lagi');
    expect(dueNote('2026-10-27', '2026-10-29')).toEqual({ note: 'terlambat 2 hari', late: true });
    expect(dueNote('2026-10-30', '2026-10-29')?.note).toBe('besok');
  });

  test('English wording', () => {
    expect(describeDue('2026-10-31', '2026-10-29', 'en').text).toBe('31 Oct 2026 · in 2 days');
    expect(dueNote('2026-10-27', '2026-10-29', 'en')).toEqual({
      note: '2 days overdue',
      late: true,
    });
    expect(dueNote('2026-10-29', '2026-10-29', 'en')?.note).toBe('today');
  });
});

describe('labels and places', () => {
  test('pmLabels keeps icon and colour, swaps the text', () => {
    const en = pmLabels('en');
    expect(en.taskStatus.in_review.label).toBe('In review');
    expect(en.taskStatus.in_review.color).toBe(TASK_STATUS_LABELS.in_review.color);
    expect(en.taskStatus.in_review.icon).toBe(TASK_STATUS_LABELS.in_review.icon);
    expect(en.priority.critical.label).toBe('Critical');
  });

  test('Indonesian pmLabels equal the source constants word for word', () => {
    const id = pmLabels('id');
    for (const [key, value] of Object.entries(TASK_STATUS_LABELS)) {
      expect(id.taskStatus[key as keyof typeof id.taskStatus].label).toBe(value.label);
    }
  });

  test('location, country and device', () => {
    expect(locationLabel({ country: null, city: null, ip: '10.0.0.1' })).toBe('Lokal');
    expect(locationLabel({ country: null, city: null, ip: '10.0.0.1' }, 'en')).toBe('Local');
    expect(countryName('ID', 'en')).toBe('Indonesia');
    expect(deviceLabel(null)).toBe('Tidak diketahui');
    expect(deviceLabel(null, 'en')).toBe('Unknown');
    expect(deviceLabel('desktop', 'en')).toBe('Desktop');
  });
});

describe('error pages', () => {
  test('Indonesian copy is unchanged', () => {
    const info = describeError({ status: 404, statusText: '', data: null, internal: true });
    expect(info.title).toBe('Halaman tidak ditemukan');
  });

  test('English copy per kind', () => {
    const info = describeError(
      { status: 403, statusText: 'x', data: null, internal: true },
      false,
      'en',
    );
    expect(info.title).toBe('Access denied');
    expect(describeError(new Error('boom'), false, 'en').title).toBe('Something went wrong');
  });
});

describe('assistant text', () => {
  test('quota and usage in both languages', () => {
    expect(usageText(1, 5)).toBe('1/5 pesan hari ini');
    expect(usageText(1, 5, 'en')).toBe('1/5 messages today');
    expect(formatResetAt(undefined, 'en')).toBe('tomorrow');
    expect(quotaMessage('2026-12-02T10:30:00.000Z', 'en')).toContain('Try again after');
    expect(quotaMessage('2026-12-02T10:30:00.000Z')).toContain('Coba lagi setelah');
  });
});

describe('format helpers', () => {
  test('dayjs locale names and plurals', () => {
    expect(dayjsLocale('en')).toBe('en-gb');
    expect(plural('en', 1, { one: 'task', other: 'tasks' })).toBe('task');
    expect(plural('en', 2, { one: 'task', other: 'tasks' })).toBe('tasks');
    expect(plural('id', 2, { one: 'tugas', other: 'tugas' })).toBe('tugas');
  });
});
