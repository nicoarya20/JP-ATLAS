/**
 * Step ⑥ "Tugas dari rapat" (05-events #8 #18): the task cards with Ubah / Abaikan, the thrown-away
 * ones folded with "Kembalikan", "Ringkasan rapat ▾" read-only, a banner when the text changed since
 * it was sorted, and the big "Buat N tugas" (no task exists before it is pressed). Someone who may
 * not confirm reads the same cards without buttons and "Menunggu dikonfirmasi oleh …".
 */
import { Accordion, Alert, Button, Group, Stack, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { FiAlertTriangle, FiInbox, FiRefreshCw } from 'react-icons/fi';
import { Link, useLocation } from 'react-router';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { EmptyState } from '~/components/ui/EmptyState';
import { DEFAULT_LOCALE, type Locale, NAMESPACES, useLocale, useT } from '~/i18n';
import { eventNotesHref, type OutcomesView, type OutcomeView } from '~/lib/events-outcomes-api';
import { confirmLabel, groupOutcomes } from './event-outcomes.view';
import { OutcomeCard } from './OutcomeCard';
import { OutcomeEditModal } from './OutcomeEditModal';
import { OutcomeDigest } from './OutcomesSummary';
import { useOutcomesStep } from './useOutcomesStep';

type Props = { eventId: string; view: OutcomesView; aiEnabled: boolean };

/** Why the big button is not there: the minutes are not sorted yet, or someone else confirms. */
export function waitingText(
  view: Pick<OutcomesView, 'can' | 'waitingFor'>,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const C = NAMESPACES.eventOutcomes[locale].outcomes;
  if (view.can.reasons.confirm === 'WRONG_STATE') {
    return NAMESPACES.eventOutcomes[locale].messages.notWaiting;
  }
  return view.waitingFor ? C.waitingFor(view.waitingFor.name) : C.waitingNobody;
}

function DiscardedList(props: {
  items: OutcomeView[];
  readOnly: boolean;
  pendingId: string | null;
  onRestore: (item: OutcomeView) => void;
}) {
  const C = useT('eventOutcomes').outcomes;
  return (
    <Stack gap="xs">
      {props.items.map((item) => (
        <Group key={item.id} gap="xs" wrap="wrap" justify="space-between">
          <Text size="sm" c="dimmed" td="line-through" miw={0} style={WRAP_ANYWHERE}>
            {item.text}
          </Text>
          {!props.readOnly && (
            <Button
              variant="light"
              loading={props.pendingId === item.id}
              disabled={props.pendingId !== null && props.pendingId !== item.id}
              onClick={() => props.onRestore(item)}
            >
              {C.restore}
            </Button>
          )}
        </Group>
      ))}
    </Stack>
  );
}

export function OutcomesStep({ eventId, view, aiEnabled }: Props) {
  const C = useT('eventOutcomes').outcomes;
  const M = useT('eventOutcomes').messages;
  const locale = useLocale();
  // Switching steps replaces the entry and keeps the "came from the detail" state.
  const { state: navState } = useLocation();
  const step = useOutcomesStep(eventId, view);
  const [editing, setEditing] = useState<OutcomeView | null>(null);
  const groups = groupOutcomes(view.items);
  const readOnly = !view.can.edit;
  const busy = step.pendingId !== null || step.confirming || step.reextracting;
  const unsorted = view.note.status !== 'waiting_confirm' && view.items.length === 0;
  const canReextract = view.can.extract && aiEnabled && view.note.updatedAt !== null;
  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Text size="sm" c="dimmed" fw={600}>
          {C.stepOf(2, C.steps)}
        </Text>
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
          <Title order={2}>{C.tasksTitle}</Title>
          <Button
            component={Link}
            to={eventNotesHref(eventId, 'teks')}
            replace
            state={navState}
            variant="subtle"
          >
            {C.backToText}
          </Button>
        </Group>
        <Text size="sm" c="dimmed">
          {C.tasksHint}
        </Text>
      </Stack>
      {view.note.stale && (
        <Alert color="warn" icon={<FiAlertTriangle size="1.25em" aria-hidden />}>
          <Group gap="xs" wrap="wrap" justify="space-between">
            <Text size="sm">{C.stale}</Text>
            {canReextract && (
              <Button
                variant="light"
                leftSection={<FiRefreshCw size="1.25em" aria-hidden />}
                loading={step.reextracting}
                disabled={busy && !step.reextracting}
                onClick={() => void step.reextract()}
              >
                {C.restale}
              </Button>
            )}
          </Group>
        </Alert>
      )}
      {unsorted ? (
        <EmptyState icon={FiInbox} title={C.notExtracted} description={M.notWaiting} />
      ) : groups.tasks.length === 0 ? (
        <EmptyState icon={FiInbox} title={C.empty} description={C.emptyHint} />
      ) : (
        <Stack gap="xs">
          {groups.tasks.map((item) => (
            <OutcomeCard
              key={item.id}
              item={item}
              readOnly={readOnly}
              busy={step.pendingId === item.id}
              locked={busy && step.pendingId !== item.id}
              refusal={step.refused?.outcomeId === item.id ? step.refused.message : null}
              onEdit={() => setEditing(item)}
              onDiscard={() => void step.discard(item)}
            />
          ))}
        </Stack>
      )}
      <Accordion variant="contained" chevronPosition="right">
        {groups.discarded.length > 0 && (
          <Accordion.Item value="discarded">
            <Accordion.Control>{C.discardedTitle(groups.discarded.length)}</Accordion.Control>
            <Accordion.Panel>
              <DiscardedList
                items={groups.discarded}
                readOnly={readOnly}
                pendingId={step.pendingId}
                onRestore={(item) => void step.restore(item)}
              />
            </Accordion.Panel>
          </Accordion.Item>
        )}
        <Accordion.Item value="summary">
          <Accordion.Control>{C.summary}</Accordion.Control>
          <Accordion.Panel>
            <OutcomeDigest summary={groups.summary} />
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
      <Group justify="flex-end" wrap="wrap">
        {view.can.confirm ? (
          <Button
            loading={step.confirming}
            disabled={busy && !step.confirming}
            onClick={() => void step.confirm()}
          >
            {confirmLabel(groups.tasks.length, locale)}
          </Button>
        ) : (
          <Text size="sm" c="dimmed" ta="right" fw={600}>
            {waitingText(view, locale)}
          </Text>
        )}
      </Group>
      <OutcomeEditModal
        item={editing}
        assignees={view.assignees}
        onClose={() => setEditing(null)}
        onSave={(patch) => (editing ? step.edit(editing, patch) : Promise.resolve(false))}
      />
    </Stack>
  );
}
