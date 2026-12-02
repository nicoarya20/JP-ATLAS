/** Header suggestion for a ready-to-close project (H-I5): mark it Selesai instead of extending the due date. */
import { Alert, Button, Group, Text } from '@mantine/core';
import type { ProjectDetail } from '@server/project/project.dto';
import { FiCheckCircle } from 'react-icons/fi';
import { confirmAction } from '~/components/ui/confirmAction';
import { useT } from '~/i18n';
import { useProjectActions } from './useProjectActions';

type Props = { project: Pick<ProjectDetail, 'id' | 'name' | 'can'> };

export function ReadyToCloseAlert({ project }: Props) {
  const { ready: READY_COPY } = useT('projectParts');
  const { setStatus } = useProjectActions();
  // T2: a status change is reversible but moves the project out of every "Berjalan" view.
  const ask = () =>
    confirmAction({
      title: READY_COPY.confirmTitle(project.name),
      body: READY_COPY.confirmBody,
      confirmLabel: READY_COPY.action,
      onConfirm: () => void setStatus.run({ id: project.id, status: 'completed' }),
    });
  return (
    <Alert color="ok" variant="light" icon={<FiCheckCircle size="1.25em" aria-hidden />}>
      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
        <Text size="sm">{READY_COPY.hint}</Text>
        {project.can.update === true && (
          <Button onClick={ask} loading={setStatus.loading}>
            {READY_COPY.action}
          </Button>
        )}
      </Group>
    </Alert>
  );
}
