/**
 * One phase of a story draft on the review screen (QC-06): name, start and end dates and description
 * are editable, the tasks inside are renamed or removed in place. Date problems come from
 * `project-draft.dates.ts` and show under their own field.
 */
import { ActionIcon, Group, Paper, SimpleGrid, Stack, Textarea, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { PHASE_DESCRIPTION_MAX } from '@server/project/project.limits';
import { FiX } from 'react-icons/fi';
import { DraftTaskRow } from './DraftTaskRow';
import type { PhaseDateErrors } from './project-draft.dates';
import type { EditablePhase } from './project-draft.flow';
import { useT } from '~/i18n';

const DATE_FORMAT = 'D MMMM YYYY';

export type PhaseEdit = Partial<Pick<EditablePhase, 'startDate' | 'endDate' | 'description'>>;

type Props = {
  phase: EditablePhase;
  errors: PhaseDateErrors | undefined;
  onRename: (name: string) => void;
  onEdit: (patch: PhaseEdit) => void;
  onRemove: () => void;
  onRenameTask: (key: string, title: string) => void;
  onRemoveTask: (key: string) => void;
};

export function DraftPhaseCard({
  phase,
  errors,
  onRename,
  onEdit,
  onRemove,
  onRenameTask,
  onRemoveTask,
}: Props) {
  const { story: COPY } = useT('projectCreate');
  return (
    <Paper withBorder p="sm" radius="md">
      <Stack gap="sm">
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <TextInput
            value={phase.name}
            onChange={(e) => onRename(e.currentTarget.value)}
            fw={600}
            style={{ minWidth: 0, flex: 1 }}
          />
          <ActionIcon
            variant="subtle"
            color="danger"
            aria-label={COPY.removePhase}
            onClick={onRemove}
            style={{ flexShrink: 0 }}
          >
            <FiX size="1.25em" aria-hidden />
          </ActionIcon>
        </Group>
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
          <DateInput
            label={COPY.phaseStart}
            placeholder={COPY.phaseDatePlaceholder}
            valueFormat={DATE_FORMAT}
            clearable
            value={phase.startDate}
            onChange={(v) => onEdit({ startDate: v || null })}
            error={errors?.startDate}
          />
          <DateInput
            label={COPY.phaseEnd}
            placeholder={COPY.phaseDatePlaceholder}
            valueFormat={DATE_FORMAT}
            clearable
            value={phase.endDate}
            onChange={(v) => onEdit({ endDate: v || null })}
            error={errors?.endDate}
          />
        </SimpleGrid>
        <Textarea
          label={COPY.phaseDescription}
          placeholder={COPY.phaseDescriptionPlaceholder}
          autosize
          minRows={1}
          maxLength={PHASE_DESCRIPTION_MAX}
          value={phase.description ?? ''}
          onChange={(e) => onEdit({ description: e.currentTarget.value })}
        />
        {phase.tasks.length > 0 && (
          <Stack gap="xs" pl="md">
            {phase.tasks.map((task) => (
              <DraftTaskRow
                key={task.key}
                task={task}
                onRename={(title) => onRenameTask(task.key, title)}
                onRemove={() => onRemoveTask(task.key)}
              />
            ))}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
