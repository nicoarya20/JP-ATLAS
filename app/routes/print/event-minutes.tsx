/**
 * `/app/events/:id/minutes/print?transcript=1&photos=1`: the meeting minutes as a print page, saved
 * as PDF through the browser's print dialog (owner decision 2 Dec 2026). Registered outside the app
 * layout so it renders without the sidebar and header; it guards itself like every /app page.
 *
 * Same access as the notes page: a hidden or missing event answers the same 404, a guest from
 * outside the project sees the created tasks as a count only, and the minutes print only once they
 * are closed (409 before, naming the step: confirm the outcomes, or mark an event without a project
 * final).
 */
import { requestEventClock } from '@server/event/events.clock';
import { getMinutes } from '@server/event/minutes.print';
import { requireUser } from '@server/guard';
import { resolveLocale } from '@server/locale.loader';
import { toPrincipal } from '@server/project/membership.query';
import { data } from 'react-router';
import { MinutesPrintView } from '~/components/events/MinutesPrintView';
import { metaMessages, NAMESPACES } from '~/i18n';
import type { Route } from './+types/event-minutes';

/** Query flag that turns an optional appendix on. */
const ON = '1';

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const M = metaMessages('eventMinutes', matches);
  // The browser offers the title as the PDF file name, so it names the meeting.
  const name = loaderData ? `${loaderData.view.event.title} · ${M.doc.kicker}` : M.meta.title;
  return [{ title: `${name} — Simple PM` }, { name: 'robots', content: 'noindex' }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const locale = await resolveLocale(request);
  const clock = requestEventClock();
  const q = new URL(request.url).searchParams;
  const r = await getMinutes(toPrincipal(actor), params.id, clock.today, {
    transcript: q.get('transcript') === ON,
    photos: q.get('photos') === ON,
    speakerLabel: NAMESPACES.eventRecordingLive[locale].speakerDefault,
  });
  if (!r.ok && r.code === 'NOT_FOUND') {
    throw data(NAMESPACES.events[locale].detail.notFound, { status: 404 });
  }
  if (!r.ok) {
    const M = NAMESPACES.eventMinutes[locale];
    throw data(r.needs === 'final' ? M.notFinal : M.notConfirmed, { status: 409 });
  }
  return { view: r.view, timeZone: clock.timeZone };
}

export default function EventMinutesPrintRoute({ loaderData }: Route.ComponentProps) {
  return <MinutesPrintView view={loaderData.view} timeZone={loaderData.timeZone} />;
}
