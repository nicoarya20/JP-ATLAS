/**
 * "+ Tugas baru" of the Tugas page, the same button turned off with the reason beside it (Q5), or
 * nothing for someone who only views projects (Pemantau, PM outside them: P3 §2 Tugas ④).
 */
import { Button, Stack, Text } from '@mantine/core';
import { FiPlus } from 'react-icons/fi';
import { Link } from 'react-router';
import { useTaskCopy } from './task-copy';

/** The new-task form (S2-11). */
export const NEW_TASK_PATH = '/app/tasks/new';

/** The task form with one project filled in (S2-11 reads `?proyek=`). */
export const newTaskInProject = (projectId: string) =>
  `${NEW_TASK_PATH}?proyek=${encodeURIComponent(projectId)}`;

const BLOCKED_ID = 'create-task-blocked';

/** May create (`allowed`), sees projects without writing any (`viewer`), or sees none yet (`none`, Q5). */
export type CreateTaskState = 'allowed' | 'viewer' | 'none';

/**
 * The same split as the `task-new` loader: `canCreate` is the server's `caps.createTask`, and
 * `seesProjects` whether any project is visible at all. The page never compares a role.
 */
export function createTaskState(canCreate: boolean, seesProjects: boolean): CreateTaskState {
  if (canCreate) return 'allowed';
  return seesProjects ? 'viewer' : 'none';
}

export function CreateTaskButton({ state }: { state: CreateTaskState }) {
  const { PAGE_COPY } = useTaskCopy();

  const icon = <FiPlus size="1.25em" aria-hidden />;
  if (state === 'viewer') return null;
  if (state === 'allowed') {
    return (
      <Button component={Link} to={NEW_TASK_PATH} leftSection={icon}>
        {PAGE_COPY.create}
      </Button>
    );
  }
  // The reason stays visible text, not a tooltip: a disabled button gets no hover or focus.
  return (
    <Stack gap={4} align="flex-end" maw={360}>
      <Button disabled leftSection={icon} aria-describedby={BLOCKED_ID}>
        {PAGE_COPY.create}
      </Button>
      <Text id={BLOCKED_ID} size="sm" c="dimmed" ta="right">
        {PAGE_COPY.createBlocked}
      </Text>
    </Stack>
  );
}
