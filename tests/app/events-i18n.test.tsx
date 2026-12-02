/** Events area in two languages: Indonesian stays word for word, English reads naturally (area D). */
import { describe, expect, it } from 'bun:test';
import { CancelEventForm } from '../../app/components/events/CancelEventModal';
import { EventDetailView } from '../../app/components/events/EventDetailView';
import { EventKindBadge } from '../../app/components/events/EventKindBadge';
import { EventStatusBadge } from '../../app/components/events/EventStatusBadge';
import { noteBadgeSpec } from '../../app/components/events/event-note-badge';
import { aiCodeText, nextStep } from '../../app/components/events/event-outcomes.view';
import { recordingErrorMessage } from '../../app/components/events/event-recordings.logic';
import { LocaleProvider } from '../../app/i18n';
import { dayHeading, formatEventTime, formatTimeRange } from '../../app/lib/events-format';
import { CLOCK, detail, render } from './event-detail.fixtures';

const inLocale = (locale: 'id' | 'en', node: React.ReactNode) =>
  render(<LocaleProvider locale={locale}>{node}</LocaleProvider>);

describe('event detail copy', () => {
  it('reads Indonesian by default and English for en', async () => {
    const ev = detail();
    const id = await inLocale('id', <EventDetailView event={ev} clock={CLOCK} />);
    expect(id).toContain('Kembali ke daftar acara');
    expect(id).toContain('Peserta');
    const en = await inLocale('en', <EventDetailView event={ev} clock={CLOCK} />);
    expect(en).toContain('Back to events');
    expect(en).toContain('Participants');
    expect(en).not.toContain('Kembali ke daftar acara');
  });

  it('shows the English cancel dialog with its reason label', async () => {
    const en = await inLocale(
      'en',
      <CancelEventForm onSubmit={async () => {}} onClose={() => {}} />,
    );
    expect(en).toContain('Reason for canceling');
    expect(en).toContain('Cancel event');
  });

  it('labels kind and status badges per language', async () => {
    expect(await inLocale('id', <EventKindBadge kind="meeting" />)).toContain('Rapat');
    expect(await inLocale('en', <EventKindBadge kind="meeting" />)).toContain('Meeting');
    expect(await inLocale('en', <EventStatusBadge status="canceled" />)).toContain('Canceled');
    expect(await inLocale('id', <EventStatusBadge status="canceled" />)).toContain('Dibatalkan');
  });
});

describe('event formatting helpers', () => {
  const startsAt = '2026-10-21T02:00:00.000Z'; // test-only, 09.00 WIB
  const endsAt = '2026-10-21T03:00:00.000Z'; // test-only

  it('keeps the Indonesian default and formats English dates and times', () => {
    expect(formatEventTime(startsAt, 'Asia/Jakarta')).toBe('09.00');
    expect(formatEventTime(startsAt, 'Asia/Jakarta', 'en')).toBe('09:00');
    expect(formatTimeRange({ startsAt, endsAt }, 'Asia/Jakarta', 'en')).toBe('09:00–10:00');
    expect(dayHeading('2026-10-20', '2026-10-20')).toStartWith('Hari ini · ');
    expect(dayHeading('2026-10-21', '2026-10-20', 'en')).toStartWith('Tomorrow · Wednesday');
  });

  it('names a note badge in both languages', () => {
    expect(noteBadgeSpec('confirmed', 2).label).toBe('Dikonfirmasi (2 tugas)');
    expect(noteBadgeSpec('confirmed', 2, undefined, 'en').label).toBe('Confirmed (2 tasks)');
  });
});

describe('outcomes and errors', () => {
  it('maps meeting AI codes to English only for English', () => {
    expect(aiCodeText('AI_DISABLED', 'id')).toBeNull();
    expect(aiCodeText('AI_DISABLED', 'en')).toBe(
      'AI features are not turned on. Typed notes can still be saved.',
    );
    expect(aiCodeText('RATE_LIMITED', 'en', 12)).toContain('12 seconds');
  });

  it('explains why Next is blocked in English', () => {
    const step = nextStep({
      outcomes: null,
      aiEnabled: true,
      dirty: false,
      empty: false,
      editable: true,
      locale: 'en',
    });
    expect(step).toMatchObject({ kind: 'blocked', reason: 'Could not sort the meeting notes' });
  });

  it('translates recording failure codes', () => {
    expect(recordingErrorMessage('RAW_DELETED')).toContain('dihapus otomatis');
    expect(recordingErrorMessage('RAW_DELETED', 'en')).toContain('deleted automatically');
    expect(recordingErrorMessage('AI_DISABLED', 'en')).toContain('Contact an admin');
  });
});
