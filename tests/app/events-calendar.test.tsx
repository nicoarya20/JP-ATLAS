/** Events calendar (H-D3c / E-14): month and week windows, days per event, the URL and the page. */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, MemoryRouter } from 'react-router';
import { EventsView } from '../../app/components/events/EventsView';
import { CALENDAR_COPY } from '../../app/components/events/events-calendar.copy';
import type { EventListItem, EventsSeed } from '../../app/lib/events-api';
import {
  CALENDAR_PAGE_SIZE,
  calendarTitle,
  calendarWindow,
  eventsByDay,
  shiftAnchor,
  toCalendarQuery,
  weekdayHeads,
  weekStartOf,
  windowDays,
} from '../../app/lib/events-calendar';
import {
  DEFAULT_EVENT_FILTERS,
  dayPatch,
  parseEventFilters,
  scalePatch,
  viewPatch,
} from '../../app/lib/events-filters';
import type { EventsClock } from '../../app/lib/events-format';
import { loader } from '../../app/routes/app/events';
import * as clockMod from '../../server/event/events.clock';
import * as eventQuery from '../../server/event/events.query';
import { EVENT_RANGE_DAYS_MAX, parseEventRange } from '../../server/event/events.range';
import * as guard from '../../server/guard';
import * as projectQuery from '../../server/project/project.query';

const WIB = 'Asia/Jakarta'; // test-only
// 25 Nov 2026 10:00 WIB, a Wednesday.
const CLOCK: EventsClock = {
  now: Date.parse('2026-11-25T03:00:00.000Z'), // test-only
  today: '2026-11-25',
  timeZone: WIB,
};

function item(id: string, startsAt: string, endsAt: string): EventListItem {
  return {
    id,
    title: `Rapat ${id}`,
    kind: 'meeting',
    startsAt,
    endsAt,
    locationType: null,
    locationText: null,
    meetingUrl: null,
    project: null,
    canceledAt: null,
    cancelReason: null,
    participants: { total: 1, isParticipant: true },
    createdByMe: true,
    noteStatus: null,
    hasNote: false,
    noteTasks: 0,
    can: {},
  };
}

describe('calendar windows', () => {
  it('starts weeks on Monday and pads a month to whole weeks', () => {
    expect(weekStartOf('2026-11-25', 1)).toBe('2026-11-23');
    expect(weekStartOf('2026-11-23', 1)).toBe('2026-11-23');
    expect(weekStartOf('2026-11-29', 1)).toBe('2026-11-23'); // Sunday ends the week
    expect(weekStartOf('2026-11-25', 0)).toBe('2026-11-22');
    // November 2026 starts on a Sunday and ends on a Monday: six rows.
    const nov = calendarWindow('2026-11-25', 'bulan', 1);
    expect(nov).toEqual({ from: '2026-10-26', to: '2026-12-06' });
    expect(windowDays(nov)).toHaveLength(42);
    // February 2027 starts on a Monday and ends on a Sunday: four rows.
    expect(windowDays(calendarWindow('2027-02-10', 'bulan', 1))).toHaveLength(28);
    expect(calendarWindow('2026-11-25', 'minggu', 1)).toEqual({
      from: '2026-11-23',
      to: '2026-11-29',
    });
  });

  it('every window is one the API accepts', () => {
    for (const anchor of ['2026-11-25', '2027-02-10', '2026-03-31'] as const) {
      for (const scale of ['bulan', 'minggu'] as const) {
        const w = calendarWindow(anchor, scale, 1);
        expect(windowDays(w).length).toBeLessThanOrEqual(EVENT_RANGE_DAYS_MAX);
        expect(parseEventRange(w.from, w.to).ok).toBe(true);
      }
    }
  });

  it('moves by a month (day clamped to the month) or by a week', () => {
    expect(shiftAnchor('2027-01-31', 'bulan', 1)).toBe('2027-02-28');
    expect(shiftAnchor('2026-11-25', 'bulan', -1)).toBe('2026-10-25');
    expect(shiftAnchor('2026-12-15', 'bulan', 1)).toBe('2027-01-15');
    expect(shiftAnchor('2026-11-25', 'minggu', 1)).toBe('2026-12-02');
  });

  it('names the month, the week and the weekday columns in Indonesian', () => {
    expect(calendarTitle('2026-11-25', 'bulan', 1)).toBe('November 2026');
    expect(calendarTitle('2026-11-25', 'minggu', 1)).toBe('23–29 Nov 2026');
    expect(calendarTitle('2026-12-02', 'minggu', 1)).toBe('30 Nov – 6 Des 2026');
    expect(weekdayHeads(1)).toEqual(['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']);
    expect(weekdayHeads(0)[0]).toBe('Min');
  });
});

describe('events per day', () => {
  const w = calendarWindow('2026-11-25', 'minggu', 1);

  it('puts an event on its team-zone day, and one past midnight on both days', () => {
    // 23.00 WIB on 24 Nov is 16.00 UTC: still the 24th in the team zone.
    const late = item('late', '2026-11-24T16:00:00.000Z', '2026-11-24T16:30:00.000Z');
    const overnight = item('night', '2026-11-25T15:00:00.000Z', '2026-11-25T18:00:00.000Z');
    const byDay = eventsByDay([late, overnight], w, WIB);
    expect(byDay.get('2026-11-24')?.map((e) => e.id)).toEqual(['late']);
    expect(byDay.get('2026-11-25')?.map((e) => e.id)).toEqual(['night']);
    expect(byDay.get('2026-11-26')?.map((e) => e.id)).toEqual(['night']);
  });

  it('an event ending at 00.00 does not reach the next day; days outside the window are cut', () => {
    const toMidnight = item('mid', '2026-11-25T15:00:00.000Z', '2026-11-25T17:00:00.000Z');
    expect(eventsByDay([toMidnight], w, WIB).has('2026-11-26')).toBe(false);
    const long = item('long', '2026-11-20T02:00:00.000Z', '2026-12-05T02:00:00.000Z');
    const days = [...eventsByDay([long], w, WIB).keys()];
    expect(days).toEqual(windowDays(w));
  });
});

describe('calendar state in the URL', () => {
  it('reads view, scale and day, falling back on anything unknown', () => {
    const f = parseEventFilters(
      new URLSearchParams('tampilan=kalender&skala=minggu&tanggal=2026-12-02'),
    );
    expect(f).toMatchObject({ tampilan: 'kalender', skala: 'minggu', tanggal: '2026-12-02' });
    const bad = parseEventFilters(
      new URLSearchParams('tampilan=peta&skala=tahun&tanggal=2026-02-31'),
    );
    expect(bad).toMatchObject({ tampilan: 'daftar', skala: 'bulan', tanggal: '' });
    expect(parseEventFilters(new URLSearchParams('tanggal=1900-01-01')).tanggal).toBe('');
  });

  it('keeps defaults out of the address', () => {
    expect(viewPatch('daftar')).toEqual({ tampilan: null });
    expect(viewPatch('kalender')).toEqual({ tampilan: 'kalender' });
    expect(scalePatch('bulan')).toEqual({ skala: null });
    expect(dayPatch('2026-11-25', '2026-11-25')).toEqual({ tanggal: null });
    expect(dayPatch('2026-12-01', '2026-11-25')).toEqual({ tanggal: '2026-12-01' });
  });

  it('asks the list endpoint for exactly the window, with the list filters', () => {
    const q = toCalendarQuery(
      { ...DEFAULT_EVENT_FILTERS, jenis: 'team', proyek: 'p1', q: ' rilis ' },
      { from: '2026-10-26', to: '2026-12-06' },
    );
    expect(q).toEqual({
      tab: 'upcoming',
      kind: 'team',
      projectId: 'p1',
      q: 'rilis',
      from: '2026-10-26',
      to: '2026-12-06',
      limit: CALENDAR_PAGE_SIZE,
    });
  });
});

function renderPage(search: string, items: EventListItem[]) {
  const filters = parseEventFilters(new URLSearchParams(search));
  const seed: EventsSeed = {
    query: toCalendarQuery(
      filters,
      calendarWindow(filters.tanggal || CLOCK.today, filters.skala, 1),
    ),
    first: { items, nextCursor: null, caps: {} },
    loadedAt: CLOCK.now,
  };
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <MemoryRouter initialEntries={[`/app/events?${search}`]}>
          <EventsView seed={seed} clock={CLOCK} canCreate={false} projects={[]} />
        </MemoryRouter>
      </MantineProvider>
    </QueryClientProvider>,
  );
}

describe('the calendar page', () => {
  const today = item('hari', '2026-11-25T02:00:00.000Z', '2026-11-25T03:00:00.000Z');

  it('draws the month grid with today marked, its events, and today listed under the grid', () => {
    const html = renderPage('tampilan=kalender', [today]);
    expect(html).toContain('November 2026');
    expect((html.match(/data-day="/g) ?? []).length).toBe(42);
    expect(html).toContain('data-day="2026-11-25" data-today="true"');
    expect(html).toContain('aria-label="Rabu, 25 November 2026, 1 acara"');
    expect(html).toContain('href="/app/events/hari"');
    expect(html).toContain('Hari ini · Rabu, 25 November');
    // The list's time tab does not apply to a calendar.
    expect(html).not.toContain('Sudah lewat');
    expect(html).toContain(CALENDAR_COPY.calendar);
  });

  it('shows "N lagi" past three events, and says so when a day is empty', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) =>
      item(id, '2026-11-25T02:00:00.000Z', '2026-11-25T03:00:00.000Z'),
    );
    expect(renderPage('tampilan=kalender', many)).toContain(CALENDAR_COPY.more(2));
    expect(renderPage('tampilan=kalender&tanggal=2026-11-26', [today])).toContain(
      CALENDAR_COPY.noEvents,
    );
  });

  it('shows a week as seven day lists', () => {
    const html = renderPage('tampilan=kalender&skala=minggu', [today]);
    expect(html).toContain('23–29 Nov 2026');
    expect((html.match(/data-calendar-day="/g) ?? []).length).toBe(7);
    expect(html).toContain('Rapat hari');
  });
});

describe('the loader seeds the calendar window', () => {
  afterEach(() => {
    for (const restore of restores.splice(0)) restore();
  });
  const restores: (() => void)[] = [];

  it('reads the month of the URL day as a range, not the tab', async () => {
    const guardSpy = spyOn(guard, 'requireUser').mockResolvedValue({
      user: { id: 'u-ana', role: 'member' },
    } as unknown as Awaited<ReturnType<typeof guard.requireUser>>);
    const clockSpy = spyOn(clockMod, 'requestEventClock').mockReturnValue({
      now: new Date(CLOCK.now),
      today: CLOCK.today,
      timeZone: WIB,
    });
    const listSpy = spyOn(eventQuery, 'listEvents').mockResolvedValue({
      ok: true,
      items: [],
      nextCursor: null,
    });
    const projectSpy = spyOn(projectQuery, 'listProjects').mockResolvedValue({
      items: [],
    } as unknown as Awaited<ReturnType<typeof projectQuery.listProjects>>);
    restores.push(
      () => guardSpy.mockRestore(),
      () => clockSpy.mockRestore(),
      () => listSpy.mockRestore(),
      () => projectSpy.mockRestore(),
    );
    const handler = createStaticHandler([
      { id: 'root', path: '/app/events', loader: loader as never, Component: () => null },
    ]);
    const ctx = await handler.query(
      new Request('http://x/app/events?tampilan=kalender&tanggal=2026-12-02'),
    );
    if (ctx instanceof Response) throw new Error(`Unexpected redirect ${ctx.status}`);
    expect(listSpy.mock.calls[0]?.[1]).toMatchObject({
      range: { from: '2026-11-30', to: '2027-01-03' },
      limit: CALENDAR_PAGE_SIZE,
    });
    const data = ctx.loaderData.root as { seed: EventsSeed };
    expect(data.seed.query).toMatchObject({ from: '2026-11-30', to: '2027-01-03' });
  });
});
