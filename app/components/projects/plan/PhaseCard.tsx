/**
 * One phase of the plan: name, status (and whether it follows the tasks or was set by hand, H-B10),
 * dates, task progress and, for managers, move/edit/remove and "back to automatic".
 */
import { ActionIcon, Button, Group, Paper, Stack, Text } from '@mantine/core';
import type { PhaseDto } from '@server/project/project-plan.dto';
import { FiArrowDown, FiArrowUp, FiCalendar, FiEdit2, FiTrash2 } from 'react-icons/fi';
import { ProgressBar } from '~/components/pm/ProgressBar';
import { type NamespaceMessages, useLocale, useT } from '~/i18n';
import { PhaseStatusBadge } from './PhaseStatusBadge';
import { describeRange, type MoveDirection, type PlanBusy } from './plan-view';

export type PhaseHandlers = {
  onMove: (phase: PhaseDto, direction: MoveDirection) => void;
  onEdit: (phase: PhaseDto) => void;
  onRemove: (phase: PhaseDto) => void;
  /** Hands a status set by hand back to the tasks. */
  onAutoStatus: (phase: PhaseDto) => void;
};

type Props = PhaseHandlers & {
  phase: PhaseDto;
  /** 0-based place in the list. */
  index: number;
  total: number;
  canManage: boolean;
  busy: PlanBusy;
};

/** Label of a move button; when it cannot move, the reason is part of the name a screen reader hears. */
function moveLabel(
  PLAN_COPY: NamespaceMessages<'projectPlan'>['plan'],
  name: string,
  direction: MoveDirection,
  atEnd: boolean,
): string {
  const base = direction === 'up' ? PLAN_COPY.moveUpOf(name) : PLAN_COPY.moveDownOf(name);
  if (!atEnd) return base;
  return `${base} (${direction === 'up' ? PLAN_COPY.atTop : PLAN_COPY.atBottom})`;
}

export function PhaseCard({
  phase,
  index,
  total,
  canManage,
  busy,
  onMove,
  onEdit,
  onRemove,
  onAutoStatus,
}: Props) {
  const locale = useLocale();
  const { plan: PLAN_COPY } = useT('projectPlan');
  const manual = phase.statusSource === 'manual';
  const mine = busy?.id === phase.id ? busy.action : null;
  // One reorder at a time: each one saves the whole order, so two in flight would overwrite each other.
  const reordering = busy?.action === 'move';
  const move = (direction: MoveDirection, atEnd: boolean, Icon: typeof FiArrowUp) => (
    <ActionIcon
      variant="default"
      aria-label={moveLabel(PLAN_COPY, phase.name, direction, atEnd)}
      title={direction === 'up' ? PLAN_COPY.moveUp : PLAN_COPY.moveDown}
      disabled={atEnd || reordering}
      loading={mine === 'move'}
      onClick={() => onMove(phase, direction)}
    >
      <Icon size="1.25em" aria-hidden />
    </ActionIcon>
  );

  return (
    <Paper component="li" withBorder p="md" data-phase={phase.id}>
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
          <Stack gap={4} miw={0} flex={1}>
            <Group gap="xs" wrap="wrap">
              {/* Clamped, not wrapped: every phase card keeps the same height (K-5). */}
              <Text fw={600} lineClamp={2}>
                {phase.name}
              </Text>
              <PhaseStatusBadge status={phase.status} />
            </Group>
            <Group gap="xs" wrap="wrap">
              <Text size="xs" c="dimmed">
                {manual ? PLAN_COPY.statusManual : PLAN_COPY.statusAuto}
              </Text>
              {manual && canManage && (
                <Button
                  variant="subtle"
                  aria-label={PLAN_COPY.statusBackToAutoOf(phase.name)}
                  loading={mine === 'auto'}
                  onClick={() => onAutoStatus(phase)}
                >
                  {PLAN_COPY.statusBackToAuto}
                </Button>
              )}
            </Group>
            <Text size="xs" c="dimmed">
              {PLAN_COPY.position(index + 1, total)}
            </Text>
            <Group gap="xs" wrap="wrap" c="dimmed">
              <FiCalendar size="1.25em" aria-hidden />
              <Text size="sm">{describeRange(phase.startDate, phase.endDate, locale)}</Text>
            </Group>
            {phase.description && (
              <Text size="sm" lineClamp={3}>
                {phase.description}
              </Text>
            )}
          </Stack>
          {canManage && (
            <Group gap="xs" wrap="wrap">
              {move('up', index === 0, FiArrowUp)}
              {move('down', index === total - 1, FiArrowDown)}
            </Group>
          )}
        </Group>
        <ProgressBar done={phase.doneCount} total={phase.taskCount} />
        {canManage && (
          <Group gap="xs" wrap="wrap">
            <Button
              variant="default"
              leftSection={<FiEdit2 size="1.25em" aria-hidden />}
              aria-label={PLAN_COPY.editOf(phase.name)}
              onClick={() => onEdit(phase)}
            >
              {PLAN_COPY.edit}
            </Button>
            <Button
              variant="light"
              color="danger"
              leftSection={<FiTrash2 size="1.25em" aria-hidden />}
              aria-label={PLAN_COPY.removeOf(phase.name)}
              loading={mine === 'remove'}
              onClick={() => onRemove(phase)}
            >
              {PLAN_COPY.remove}
            </Button>
          </Group>
        )}
      </Stack>
    </Paper>
  );
}
