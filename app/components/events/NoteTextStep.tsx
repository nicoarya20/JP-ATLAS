/**
 * Step ⑤b "Periksa teksnya" (05-events #17): the minutes box, "Cara lain" (photo → text), the photos
 * of the minutes, "Simpan dan keluar" and the big "Lanjut ›" that lets the AI sort the text into
 * tasks. "Lanjut" is greyed out with its reason when sorting cannot happen now (no project, AI off,
 * empty text, no right); the reason is written out, not only in a tooltip.
 */
import { Alert, Button, Divider, Group, Stack, Text, Title } from '@mantine/core';
import { EVENT_NOTE_BODY_MAX } from '@server/event/events.dto';
import { FiAlertTriangle, FiLink, FiSave } from 'react-icons/fi';
import { Link } from 'react-router';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { notify } from '~/components/ui/notify';
import { localeTag, useLocale, useT } from '~/i18n';
import { FROM_EVENT_NOTES } from '~/lib/event-return';
import { type EventDetail, eventEditHref } from '~/lib/events-api';
import type { OutcomesView } from '~/lib/events-outcomes-api';
import type { NoteSourceView } from '~/lib/events-photos-api';
import type { RecordingView } from '~/lib/events-recordings-api';
import { EventNoteEditor } from './EventNoteEditor';
import { blockFits } from './event-recordings.logic';
import { NotePhotoList } from './NotePhotoList';
import { NoteRecordingList } from './NoteRecordingList';
import { PhotoToTextButton } from './PhotoToTextButton';
import { RecordingToTextButton } from './RecordingToTextButton';
import { useNoteTextStep } from './useNoteTextStep';

type Props = {
  event: EventDetail;
  outcomes: OutcomesView | null;
  aiEnabled: boolean;
  /** Why photos cannot be read here (AI or storage off), or null when they can. */
  photoReason: string | null;
  photos: NoteSourceView[];
  recordings: RecordingView[];
  /** Why recordings cannot be transcribed here, or null when they can. */
  recordingReason: string | null;
  loadedAt: number;
  viewerId: string;
  timeZone: string;
};

function NoProjectAlert({ event, reason }: { event: EventDetail; reason: string }) {
  const C = useT('eventOutcomes').outcomes;
  return (
    <Alert color="warn" icon={<FiLink size="1.25em" aria-hidden />}>
      <Stack gap="xs">
        <Text size="sm">{reason}</Text>
        {event.can.update === true && (
          <Group>
            <Button
              component={Link}
              to={eventEditHref(event.id)}
              state={FROM_EVENT_NOTES}
              variant="light"
            >
              {C.editEvent}
            </Button>
          </Group>
        )}
      </Stack>
    </Alert>
  );
}

export function NoteTextStep(props: Props) {
  const NOTES_COPY = useT('events').notes;
  const AI_COPY = useT('eventOutcomes').ai;
  const locale = useLocale();
  const C = useT('eventOutcomes').outcomes;
  const R = useT('eventOutcomes').recordings;
  const { event, outcomes, aiEnabled, photoReason, timeZone } = props;
  const step = useNoteTextStep({ event, outcomes, aiEnabled });
  const { state, dispatch, busy, editable, next, aiOn } = step;
  const blocked = next.kind === 'blocked' ? next : null;
  const conflictOrBusy = state.conflict !== null || busy !== null;
  const insert = (text: string) => dispatch({ type: 'append', text });
  /** A transcript can be as long as the whole limit: refuse it with a reason instead of a broken save. */
  const insertRecording = (block: string): boolean => {
    if (!blockFits(state.text, block)) {
      notify.error(
        R.tooLongTitle,
        R.tooLong(EVENT_NOTE_BODY_MAX.toLocaleString(localeTag(locale))),
      );
      return false;
    }
    insert(block);
    return true;
  };
  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Text size="sm" c="dimmed" fw={600}>
          {C.stepOf(1, C.steps)}
        </Text>
        <Title order={2}>{C.textTitle}</Title>
      </Stack>
      {blocked?.noProject && <NoProjectAlert event={event} reason={blocked.reason} />}
      {!aiOn && (
        <Alert color="warn" icon={<FiAlertTriangle size="1.25em" aria-hidden />}>
          {C.aiOff}
        </Alert>
      )}
      {editable ? (
        <EventNoteEditor
          state={state}
          dispatch={dispatch}
          onSave={() => undefined}
          saving={null}
          allowFinal={false}
          withActions={false}
          hint={C.textHint}
        />
      ) : (
        <Stack gap={4}>
          <Text style={WRAP_PRE_ANYWHERE}>
            {state.saved.trim() ? state.saved : NOTES_COPY.empty}
          </Text>
          <Text size="xs" c="dimmed">
            {C.readOnly}
          </Text>
        </Stack>
      )}
      {editable && (
        <Stack gap="xs">
          <Divider label={C.otherWays} labelPosition="left" />
          <Group gap="md" wrap="wrap" align="flex-start">
            <PhotoToTextButton
              eventId={event.id}
              timeZone={timeZone}
              disabledReason={aiOn ? photoReason : AI_COPY.disabled}
              onText={insert}
            />
            <RecordingToTextButton
              eventId={event.id}
              eventTitle={event.title}
              timeZone={timeZone}
              disabledReason={props.recordingReason}
              onText={insertRecording}
            />
          </Group>
        </Stack>
      )}
      <NotePhotoList
        eventId={event.id}
        timeZone={timeZone}
        initial={props.photos}
        loadedAt={props.loadedAt}
        canWrite={editable}
        viewerId={props.viewerId}
        canManage={event.can.update === true}
        onInsert={insert}
      />
      <NoteRecordingList
        eventId={event.id}
        timeZone={timeZone}
        initial={props.recordings}
        loadedAt={props.loadedAt}
        canWrite={editable}
        viewerId={props.viewerId}
        canManage={event.can.update === true}
        onInsert={insertRecording}
      />
      <Divider />
      <Stack gap="xs" align="flex-end">
        <Group gap="xs" wrap="wrap" justify="flex-end">
          {editable && (
            <Button
              variant="default"
              leftSection={<FiSave size="1.25em" aria-hidden />}
              loading={busy === 'save'}
              disabled={conflictOrBusy && busy !== 'save'}
              onClick={() => void step.saveAndExit()}
            >
              {C.saveAndExit}
            </Button>
          )}
          <Button
            size="md"
            loading={busy === 'next'}
            disabled={blocked !== null || (conflictOrBusy && busy !== 'next')}
            onClick={() => void step.onNext()}
          >
            {C.next}
          </Button>
        </Group>
        <Text size="xs" c="dimmed" ta="right" aria-live="polite">
          {busy === 'next' ? `${C.extracting} ${AI_COPY.waitHint}` : C.nextCaption}
        </Text>
        {blocked && !blocked.noProject && !blocked.aiOff && (
          <Text size="sm" c="dimmed" ta="right">
            {blocked.reason}
          </Text>
        )}
      </Stack>
    </Stack>
  );
}
