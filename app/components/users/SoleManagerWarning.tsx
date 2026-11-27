/**
 * The AD-17 warning dialog: the person alone manages live projects, so the block or rejection
 * waits until each project has another Pengelola. Lists the projects (each opens its page) and
 * links to `/dashboard/projects`, where an Admin changes the Pengelola.
 */
import { Alert, Anchor, Button, Group, List, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { FiAlertTriangle, FiArrowRight } from 'react-icons/fi';
import { Link } from 'react-router';
import { projectHref } from '~/components/projects/ProjectCard';
import type { AdminUser } from '~/lib/admin-users-api';
import {
  ADMIN_PROJECTS_PATH,
  SOLE_MANAGER_COPY as COPY,
  SOLE_MANAGER_SHOWN,
  type SoleManagerAction,
  type SoleManagerCheck,
  soleManagerOrUnknown,
} from './sole-manager';

type Props = { check: SoleManagerCheck; action: SoleManagerAction; onClose: () => void };

export function SoleManagerWarning({ check, action, onClose }: Props) {
  const shown = check.projects.slice(0, SOLE_MANAGER_SHOWN);
  const rest = check.total - shown.length;
  return (
    <Stack gap="sm">
      <Alert color="warn" icon={<FiAlertTriangle size="1.25em" aria-hidden />}>
        <Text size="sm" fw={600}>
          {COPY.lead(check.total)}
        </Text>
        <Text size="sm">{COPY.why[action]}</Text>
      </Alert>
      <List size="sm" spacing={4}>
        {shown.map((p) => (
          <List.Item key={p.id}>
            <Anchor component={Link} to={projectHref(p.id)} onClick={onClose}>
              {p.name}
            </Anchor>
          </List.Item>
        ))}
        {rest > 0 && <List.Item>{COPY.more(rest)}</List.Item>}
      </List>
      <Group justify="flex-end" gap="xs" wrap="wrap">
        <Button variant="default" onClick={onClose}>
          {COPY.close}
        </Button>
        <Button
          component={Link}
          to={ADMIN_PROJECTS_PATH}
          onClick={onClose}
          rightSection={<FiArrowRight size="1.25em" aria-hidden />}
        >
          {COPY.openProjects}
        </Button>
      </Group>
    </Stack>
  );
}

/**
 * Runs `proceed` (open the ban or reject dialog) unless the person alone manages live projects;
 * then the warning opens instead. `setBusy` keeps the row's button spinning while the check loads.
 */
export async function unlessSoleManager(
  user: AdminUser,
  action: SoleManagerAction,
  proceed: () => void,
  setBusy: (id: string | null) => void,
  load: (userId: string) => Promise<SoleManagerCheck | null> = soleManagerOrUnknown,
): Promise<void> {
  setBusy(user.id);
  const check = await load(user.id);
  setBusy(null);
  if (!check?.soleManager) return proceed();
  const id = modals.open({
    title: COPY.title(user.name),
    children: <SoleManagerWarning check={check} action={action} onClose={() => modals.close(id)} />,
  });
}
