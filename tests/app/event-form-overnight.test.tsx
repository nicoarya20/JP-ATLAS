/** Events past midnight (H-D3k): the "Tanggal selesai" field, its checks and the instants sent. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { useForm } from '@mantine/form';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { EventFormView } from '../../app/components/events/EventFormView';
import {
  type EventFormValues,
  endDayOf,
  newEventValues,
  showsEndDate,
  toCreateEventBody,
  validateEvent,
} from '../../app/lib/event-form';
import { EVENT_FORM_COPY as COPY } from '../../app/lib/event-form.copy';

const WIB = 'Asia/Jakarta'; // test-only

const filled = (over: Partial<EventFormValues> = {}): EventFormValues => ({
  ...newEventValues('2026-10-20'), // test-only
  title: 'Malam keakraban',
  date: '2026-10-21',
  startTime: '22:00',
  endTime: '23:30',
  ...over,
});

function Harness({ values }: { values: Partial<EventFormValues> }) {
  const form = useForm<EventFormValues>({ initialValues: filled(values) });
  return (
    <EventFormView
      form={form}
      projects={[]}
      more={false}
      onToggleMore={() => {}}
      saving={false}
      serverError={null}
      cancelTo="/app/events"
      onSubmit={() => {}}
    />
  );
}

const render = (values: Partial<EventFormValues>) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <DatesProvider settings={{ locale: 'en' }}>
          <MemoryRouter>
            <Harness values={values} />
          </MemoryRouter>
        </DatesProvider>
      </MantineProvider>
    </QueryClientProvider>,
  );

describe('the Tanggal selesai field', () => {
  it('stays out of sight for an ordinary same-day event, and stage 1 keeps four fields', () => {
    const html = render({});
    expect(html).not.toContain(COPY.endDate);
    expect([...html.matchAll(/data-event-field="([a-z]+)"/g)].map((m) => m[1])).toEqual([
      'title',
      'when',
      'location',
      'participants',
    ]);
  });

  it('appears, on the start day, as soon as the end time is not after the start time', () => {
    expect(showsEndDate(filled({ endTime: '01:00' }))).toBe(true);
    expect(showsEndDate(filled({ endTime: '22:00' }))).toBe(true);
    expect(showsEndDate(filled())).toBe(false);
    expect(showsEndDate(filled({ endTime: '' }))).toBe(false);
    const html = render({ endTime: '01:00' });
    expect(html).toContain(COPY.endDate);
    expect(html).toContain(COPY.endDateHint);
  });

  it('stays while a later end day is chosen, whatever the times say', () => {
    const v = filled({ endDate: '2026-10-22', endTime: '23:30' });
    expect(showsEndDate(v)).toBe(true);
    expect(endDayOf(v)).toBe('2026-10-22');
    expect(endDayOf(filled())).toBe('2026-10-21');
    expect(render({ endDate: '2026-10-22' })).toContain(COPY.endDate);
  });
});

describe('checks across midnight', () => {
  it('an end before the start on the same day still says so, pointing at the end time', () => {
    expect(validateEvent(filled({ endTime: '01:00' }), WIB).endTime).toBe(COPY.endBeforeStart);
  });

  it('accepts 22.00 → 01.00 the next day', () => {
    expect(validateEvent(filled({ endTime: '01:00', endDate: '2026-10-22' }), WIB)).toEqual({});
  });

  it('refuses an end day before the start day', () => {
    expect(validateEvent(filled({ endDate: '2026-10-20' }), WIB).endDate).toBe(
      COPY.endDateBeforeStart,
    );
  });

  it('refuses an end that does not exist', () => {
    expect(validateEvent(filled({ date: '2026-02-28', endDate: '2026-02-30' }), WIB).endDate).toBe(
      COPY.badTime,
    );
  });
});

describe('the body sent', () => {
  it('builds the end instant on the end day, in the team zone', () => {
    const body = toCreateEventBody(filled({ endTime: '01:00', endDate: '2026-10-22' }), WIB);
    // 22.00 on 21 Oct and 01.00 on 22 Oct in WIB (UTC+7).
    expect(body).toMatchObject({
      startsAt: '2026-10-21T15:00:00.000Z',
      endsAt: '2026-10-21T18:00:00.000Z',
    });
  });

  it('uses the start day when no end day is chosen, as before', () => {
    expect(toCreateEventBody(filled(), WIB)).toMatchObject({
      startsAt: '2026-10-21T15:00:00.000Z',
      endsAt: '2026-10-21T16:30:00.000Z',
    });
  });
});
