import { requestEventClock } from '@server/event/events.clock';
import { getEvent } from '@server/event/events.query';
import { getOutcomes } from '@server/event/outcomes.read';
import { requireUser } from '@server/guard';
import { resolveLocale } from '@server/locale.loader';
import { toPrincipal } from '@server/project/membership.query';
import { useQuery } from '@tanstack/react-query';
import { data } from 'react-router';
import { EventDetailView } from '~/components/events/EventDetailView';
import { metaMessages, NAMESPACES } from '~/i18n';
import { type EventDetail, eventKeys, fetchEvent } from '~/lib/events-api';
import { fetchOutcomes, type OutcomesView, outcomeKeys } from '~/lib/events-outcomes-api';
import { toJson } from '~/lib/loader-json';
import type { Route } from './+types/event-detail';

export function meta({ loaderData, matches }: Route.MetaArgs) {
  const title = loaderData?.event.title;
  return [
    { title: `${title ?? metaMessages('events', matches).detail.fallbackTitle} — Simple PM` },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const locale = await resolveLocale(request);
  const clock = requestEventClock();
  const principal = toPrincipal(actor);
  const res = await getEvent(principal, params.id);
  // Missing, in the Trash and hidden from this viewer all answer the same friendly 404 (D8).
  if (!res.ok) throw data(NAMESPACES.events[locale].detail.notFound, { status: 404 });
  // Only a project event has outcomes to review or show (05-events #6); the rest skip the read.
  const outcomes = res.event.project ? await getOutcomes(principal, params.id, clock.today) : null;
  return {
    event: toJson<EventDetail>(res.event),
    outcomes: outcomes?.ok ? toJson<OutcomesView>(outcomes.view) : null,
    clock: { now: clock.now.getTime(), today: clock.today, timeZone: clock.timeZone },
    loadedAt: Date.now(),
  };
}

/** One event: when, where, guests, and the Batalkan / Hapus actions the server allows. */
export default function EventDetailPage({ loaderData, params }: Route.ComponentProps) {
  // Every event write invalidates `eventKeys.all`, so a cancel refetches and the page turns Dibatalkan.
  const { data: event } = useQuery({
    queryKey: eventKeys.detail(params.id),
    queryFn: () => fetchEvent(params.id),
    initialData: loaderData.event,
    initialDataUpdatedAt: loaderData.loadedAt,
  });
  const { data: outcomes } = useQuery({
    queryKey: outcomeKeys.detail(params.id),
    queryFn: () => fetchOutcomes(params.id),
    initialData: loaderData.outcomes ?? undefined,
    initialDataUpdatedAt: loaderData.loadedAt,
    enabled: event.project !== null,
  });
  return <EventDetailView event={event} clock={loaderData.clock} outcomes={outcomes ?? null} />;
}
