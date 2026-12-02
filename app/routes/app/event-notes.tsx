import { aiAvailable, isMeetingAudioAvailable } from '@server/ai/ai.resolve';
import { meetingAiMessages } from '@server/ai/meeting.limits';
import { requestEventClock } from '@server/event/events.clock';
import { getEvent } from '@server/event/events.query';
import { listRecordings } from '@server/event/note-recordings.service';
import { listPhotos } from '@server/event/note-sources.service';
import { getOutcomes } from '@server/event/outcomes.read';
import { requireUser } from '@server/guard';
import { resolveLocale } from '@server/locale.loader';
import { PM_ERRORS } from '@server/pm/errors';
import { toPrincipal } from '@server/project/membership.query';
import { storageEnabled } from '@server/storage';
import { useQuery } from '@tanstack/react-query';
import { data, useSearchParams } from 'react-router';
import { EventNotesPage } from '~/components/events/EventNotesPage';
import { errorText, type Locale, metaMessages, NAMESPACES } from '~/i18n';
import { type EventDetail, eventKeys, fetchEvent } from '~/lib/events-api';
import {
  fetchOutcomes,
  noteStepOf,
  type OutcomesView,
  outcomeKeys,
} from '~/lib/events-outcomes-api';
import type { NoteSourceView } from '~/lib/events-photos-api';
import type { RecordingView } from '~/lib/events-recordings-api';
import { toJson } from '~/lib/loader-json';
import type { Route } from './+types/event-notes';

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: `${metaMessages('events', matches).meta.notes} — Simple PM` }];
}

/** Why a photo cannot be read on this server, or null when it can. */
function photoReason(aiOn: boolean, locale: Locale): string | null {
  if (!aiOn) return meetingAiMessages(locale).disabled;
  return storageEnabled()
    ? null
    : errorText(locale, 'STORAGE_DISABLED', PM_ERRORS.STORAGE_DISABLED.message);
}

/** Why a recording cannot be transcribed on this server, or null when it can. */
function recordingReason(audioOn: boolean, locale: Locale): string | null {
  if (!audioOn) return meetingAiMessages(locale).disabled;
  return storageEnabled()
    ? null
    : errorText(locale, 'STORAGE_DISABLED', PM_ERRORS.STORAGE_DISABLED.message);
}

export async function loader({ request, params }: Route.LoaderArgs) {
  // Page loaders run in parallel with the layout's, so this page guards itself (tests/app-routes).
  const actor = await requireUser(request);
  const principal = toPrincipal(actor);
  const clock = requestEventClock();
  const locale = await resolveLocale(request);
  const res = await getEvent(principal, params.id);
  // Missing, in the Trash and hidden from this viewer all answer the same friendly 404 as the detail.
  if (!res.ok) throw data(NAMESPACES.events[locale].detail.notFound, { status: 404 });
  const [outcomes, photos, recordings, aiOn, photoOn, audioOn] = await Promise.all([
    getOutcomes(principal, params.id, clock.today),
    listPhotos(principal, params.id),
    listRecordings(principal, params.id),
    aiAvailable('meeting_outcomes'),
    aiAvailable('meeting_photo'),
    isMeetingAudioAvailable(),
  ]);
  return {
    event: toJson<EventDetail>(res.event),
    outcomes: outcomes.ok ? toJson<OutcomesView>(outcomes.view) : null,
    photos: photos.ok ? toJson<NoteSourceView[]>(photos.value.items) : [],
    recordings: recordings.ok ? toJson<RecordingView[]>(recordings.value.items) : [],
    aiEnabled: aiOn,
    photoReason: photoReason(photoOn, locale),
    recordingAvailable: recordingReason(audioOn, locale) === null,
    recordingReason: recordingReason(audioOn, locale),
    viewerId: actor.user.id,
    timeZone: clock.timeZone,
    loadedAt: Date.now(),
  };
}

/** Meeting notes in steps: check the text (⑤b), then the tasks from the meeting (⑥). */
export default function EventNotesRoute({ loaderData, params }: Route.ComponentProps) {
  const [search] = useSearchParams();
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
  });
  return (
    <EventNotesPage
      step={noteStepOf(search.get('langkah'))}
      event={event}
      outcomes={outcomes ?? null}
      photos={loaderData.photos}
      aiEnabled={loaderData.aiEnabled}
      photoReason={loaderData.photoReason}
      recordings={loaderData.recordings}
      recordingReason={loaderData.recordingReason}
      viewerId={loaderData.viewerId}
      timeZone={loaderData.timeZone}
      loadedAt={loaderData.loadedAt}
    />
  );
}
