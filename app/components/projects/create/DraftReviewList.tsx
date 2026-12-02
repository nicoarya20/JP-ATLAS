/**
 * The phases and loose tasks of a story draft, editable before the project is created (plan §4.8:
 * "AI hanya mengusulkan; pengguna memeriksa draf sebelum proyek dibuat"). Phases carry editable dates
 * and description (QC-06); tasks are renamed or removed, their hints stay read-only.
 */
import { Stack, Text } from '@mantine/core';
import { useT } from '~/i18n';
import { DraftPhaseCard, type PhaseEdit } from './DraftPhaseCard';
import { DraftTaskRow } from './DraftTaskRow';
import type { PhaseDateErrors } from './project-draft.dates';
import type { EditableDraft } from './project-draft.flow';

type Props = {
  draft: EditableDraft;
  /** Date problems per phase key; see `phaseDateProblems`. */
  dateErrors: ReadonlyMap<string, PhaseDateErrors>;
  onRenamePhase: (key: string, name: string) => void;
  onEditPhase: (key: string, patch: PhaseEdit) => void;
  onRenameTask: (key: string, title: string) => void;
  onRemovePhase: (key: string) => void;
  onRemoveTask: (key: string) => void;
};

export function DraftReviewList({
  draft,
  dateErrors,
  onRenamePhase,
  onEditPhase,
  onRenameTask,
  onRemovePhase,
  onRemoveTask,
}: Props) {
  const { story: COPY } = useT('projectCreate');
  return (
    <Stack gap="md">
      <Stack gap="xs">
        <Text fw={600} size="sm">
          {COPY.phasesTitle}
        </Text>
        {draft.phases.length === 0 ? (
          <Text size="sm" c="dimmed">
            {COPY.noPhases}
          </Text>
        ) : (
          draft.phases.map((phase) => (
            <DraftPhaseCard
              key={phase.key}
              phase={phase}
              errors={dateErrors.get(phase.key)}
              onRename={(name) => onRenamePhase(phase.key, name)}
              onEdit={(patch) => onEditPhase(phase.key, patch)}
              onRemove={() => onRemovePhase(phase.key)}
              onRenameTask={onRenameTask}
              onRemoveTask={onRemoveTask}
            />
          ))
        )}
      </Stack>
      <Stack gap="xs">
        <Text fw={600} size="sm">
          {COPY.looseTasksTitle}
        </Text>
        {draft.looseTasks.length === 0 ? (
          <Text size="sm" c="dimmed">
            {COPY.noLooseTasks}
          </Text>
        ) : (
          <Stack gap="xs">
            {draft.looseTasks.map((task) => (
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
    </Stack>
  );
}
