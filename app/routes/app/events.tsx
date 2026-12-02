import { appCaps } from '@server/access/capabilities';
import { requestEventClock } from '@server/event/events.clock';
import { listEvents } from '@server/event/events.query';
import { parseEventRange } from '@server/event/events.range';
import { requireUser } from '@server/guard';
import type { IsoDate } from '@server/metrics/dates';
import { toPrincipal } from '@server/project/membership.query';
import { listProjects } from '@server/project/project.query';
import { EventsView } from '~/components/events/EventsView';
import { metaMessages } from '~/i18n';
import { FIRST_DAY_OF_WEEK } from '~/lib/date-config';
import type { EventPage, EventsSeed } from '~/lib/events-api';
import { calendarWindow, toCalendarQuery, type WeekStart } from '~/lib/events-calendar';
import { type EventFilters, parseEventFilters, toEventQuery } from '~/lib/events-filters';
import { toJson } from '~/lib/loader-json';
import type { Route } from './+types/events';

/** Projects offered by the Proyek filter, by name; more than this is rare in a family team. */
const PROJECT_OPTION_LIMIT = 100;

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: `${metaMessages('events', matches).meta.list} — Simple PM` }];
}

/**
 * The query the page opens on: the list's, or the calendar window the URL names (built by the
 * same helpers the client uses, so the seed matches the client's first query exactly).
 */
function firstQuery(filters: EventFilters, today: IsoDate) {
  if (filters.tampilan === 'daftar') return toEventQuery(filters);
  const span = calendarWindow(
    filters.tanggal || today,
    filters.skala,
    FIRST_DAY_OF_WEEK as WeekStart,
  );
  return toCalendarQuery(filters, span);
}

export async function loader({ request }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const principal = toPrincipal(actor);
  const eventClock = requestEventClock();
  const filters = parseEventFilters(new URL(request.url).searchParams);
  const query = firstQuery(filters, eventClock.today);
  const canCreate = appCaps(principal).createEvent;
  // The same parser as `GET /events`; the window is built from a validated day, so it always passes.
  const parsed = parseEventRange(query.from, query.to);
  const range = parsed.ok ? parsed.range : undefined;
  const [page, projects] = await Promise.all([
    listEvents(
      principal,
      { ...query, range, kind: query.kind ? [query.kind] : undefined },
      eventClock,
    ),
    listProjects(principal, {
      scope: 'all',
      sort: 'name',
      limit: PROJECT_OPTION_LIMIT,
      offset: 0,
      now: eventClock.now,
    }),
  ]);
  const seed: EventsSeed = {
    query,
    // No cursor is sent, so BAD_CURSOR cannot happen; a failed read is left to the client fetch.
    first: page.ok
      ? toJson<EventPage>({
          items: page.items,
          nextCursor: page.nextCursor,
          caps: { createEvent: canCreate },
        })
      : null,
    loadedAt: Date.now(),
  };
  return {
    seed,
    canCreate,
    clock: {
      now: eventClock.now.getTime(),
      today: eventClock.today,
      timeZone: eventClock.timeZone,
    },
    projects: projects.items.map((p) => ({ value: p.id, label: p.name })),
  };
}

/** Filters only change the query string; react-query fetches, so the loader need not run again. */
export function shouldRevalidate({ currentUrl, nextUrl }: { currentUrl: URL; nextUrl: URL }) {
  return currentUrl.pathname !== nextUrl.pathname;
}

/** Events: upcoming and past events the viewer may see, by day in a list or in a calendar. */
export default function EventsPage({ loaderData }: Route.ComponentProps) {
  return <EventsView {...loaderData} />;
}
