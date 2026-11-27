/**
 * Pengaturan › Pemberitahuan, for real (M09, P9 G-07): the team's notification defaults. Reads and
 * writes `GET/PUT /api/settings/team-notifications` (Admin + super-admin). The two switches are
 * defaults for people who have not chosen for themselves; the reminder list pre-fills new events.
 */
import { Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FiRefreshCw } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { notify } from '~/components/ui/notify';
import { client } from '~/lib/eden';
import { unwrap } from '~/lib/projects-api';
import { TEAM_NOTIFICATIONS_COPY as COPY } from './pemberitahuan.copy';
import {
  type TeamNotifications,
  TeamNotificationsForm,
  type TeamNotificationsInput,
} from './pemberitahuan.form';

export const TEAM_NOTIFICATIONS_KEY = ['team-notifications'] as const;

const fetchTeamNotifications = async () =>
  unwrap(await client.api.settings['team-notifications'].get()) as TeamNotifications;
const saveTeamNotifications = async (body: TeamNotificationsInput) =>
  unwrap(await client.api.settings['team-notifications'].put(body)) as TeamNotifications;

export function PemberitahuanPanel() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: TEAM_NOTIFICATIONS_KEY, queryFn: fetchTeamNotifications });
  const save = useMutation({
    mutationFn: saveTeamNotifications,
    onSuccess: (saved) => {
      qc.setQueryData(TEAM_NOTIFICATIONS_KEY, saved);
      notifications.show({ color: 'teal', message: COPY.saved });
    },
    onError: (e) => notify.fail(COPY.saveFailed, e),
  });

  if (q.isPending)
    return (
      <Text size="sm" c="dimmed" ta="center" py="xl">
        {COPY.loading}
      </Text>
    );
  if (q.isError)
    return (
      <EmptyState
        icon={FiRefreshCw}
        title={COPY.loadFailed}
        description={COPY.loadFailedHint}
        action={{ label: COPY.retry, onClick: () => void q.refetch() }}
      />
    );

  // Keyed by the saved value, so a successful save restarts the form from what the server kept.
  return (
    <TeamNotificationsForm
      key={JSON.stringify(q.data)}
      initial={q.data}
      saving={save.isPending}
      onSave={(next) => save.mutate(next)}
    />
  );
}
