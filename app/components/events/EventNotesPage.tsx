/**
 * The meeting notes steps page (05-events #17, `/app/events/:id/notes`): one job per screen.
 * `?langkah=teks` is ⑤b (check the text), `?langkah=tugas` is ⑥ (tasks from the meeting). Voice
 * minutes do not exist yet, so there are two steps. Confirmed outcomes show ⑦ instead of a step;
 * final minutes of an event without a project show only that they are final.
 */
import { Alert, Box, Button, Group, Stack, Text, Title } from '@mantine/core';
import { FiArrowLeft, FiCheckCircle } from 'react-icons/fi';
import { Link } from 'react-router';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { PageContainer } from '~/components/ui/PageContainer';
import { useT } from '~/i18n';
import { type EventDetail, eventHref } from '~/lib/events-api';
import type { NoteStep, OutcomesView } from '~/lib/events-outcomes-api';
import type { NoteSourceView } from '~/lib/events-photos-api';
import type { RecordingView } from '~/lib/events-recordings-api';
import { MinutesExportButton } from './MinutesExportButton';
import { minutesExportBlock } from './minutes-export.rule';
import { NoteTextStep } from './NoteTextStep';
import { OutcomesStep } from './OutcomesStep';
import { OutcomesSummary } from './OutcomesSummary';
import { useReturnToEvent } from './useReturnToEvent';

type Props = {
  step: NoteStep;
  event: EventDetail;
  outcomes: OutcomesView | null;
  photos: NoteSourceView[];
  aiEnabled: boolean;
  /** Why photos cannot be read here (AI or storage off), or null. */
  photoReason: string | null;
  recordings: RecordingView[];
  /** Why a recording cannot be transcribed here (speech-to-text or storage off), or null. */
  recordingReason: string | null;
  viewerId: string;
  timeZone: string;
  loadedAt: number;
};

function Body(props: Props) {
  const C = useT('eventOutcomes').outcomes;
  const { step, event, outcomes } = props;
  if (outcomes?.note.status === 'confirmed' && !event.project) {
    // Without a project there are no outcomes: the minutes were marked final (like the detail page).
    return (
      <Alert color="ok" icon={<FiCheckCircle size="1.25em" aria-hidden />}>
        {C.alreadyFinal}
      </Alert>
    );
  }
  if (outcomes?.note.status === 'confirmed') {
    return (
      <Stack gap="md">
        <Alert color="ok" icon={<FiCheckCircle size="1.25em" aria-hidden />}>
          {C.alreadyConfirmed}
        </Alert>
        <OutcomesSummary view={outcomes} />
      </Stack>
    );
  }
  if (step === 'tugas' && outcomes) {
    return <OutcomesStep eventId={event.id} view={outcomes} aiEnabled={props.aiEnabled} />;
  }
  return <NoteTextStep {...props} />;
}

export function EventNotesPage(props: Props) {
  const C = useT('eventOutcomes').outcomes;
  const { event, outcomes } = props;
  // `can.edit` is the confirm policy while the minutes are open: may this viewer close them?
  const blocked = minutesExportBlock(
    event.project !== null,
    outcomes?.note.status ?? event.note?.status ?? null,
    outcomes?.can.edit === true || outcomes?.can.confirm === true,
  );
  const { onLinkClick } = useReturnToEvent(event.id);
  return (
    <PageContainer size="narrow">
      <Box>
        {/* Still a Link (new tab, SSR); a plain click pops to the detail or replaces with it. */}
        <Button
          component={Link}
          to={eventHref(event.id)}
          onClick={onLinkClick}
          variant="subtle"
          px="xs"
          leftSection={<FiArrowLeft size="1.25em" aria-hidden />}
        >
          {C.back}
        </Button>
      </Box>
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <Stack gap={4} miw={0} style={{ flex: 1 }}>
          <Title order={1}>{C.pageTitle}</Title>
          <Text c="dimmed" style={WRAP_ANYWHERE}>
            {event.title}
          </Text>
        </Stack>
        <MinutesExportButton eventId={event.id} blocked={blocked} />
      </Group>
      <Body {...props} />
    </PageContainer>
  );
}
