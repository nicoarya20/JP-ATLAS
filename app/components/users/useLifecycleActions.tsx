/** P11 AD-16 actions with T2 dialogs, loading state and feedback: deactivate an account, end every session. */
import { Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { notify } from '~/components/ui/notify';
import type { AdminUser } from '~/lib/admin-users-api';
import { unlessSoleManager } from './SoleManagerWarning';
import { LIFECYCLE_COPY as COPY, deactivateUser, revokeAllSessions } from './user-lifecycle';

export function useLifecycleActions({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const settle = async (message: string) => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin-users'] }),
      qc.invalidateQueries({ queryKey: ['admin-users-stats'] }),
      qc.invalidateQueries({ queryKey: ['admin-user-history'] }),
    ]);
    notifications.show({ color: 'teal', message });
    onDone();
  };

  const deactivateMutation = useMutation({
    mutationFn: (u: AdminUser) => deactivateUser(u.id),
    onMutate: (u) => setBusyId(u.id),
    onSettled: () => setBusyId(null),
    onSuccess: (r, u) => settle(COPY.deactivated(u.name, r.revokedSessions)),
    onError: (e) => notify.fail(COPY.deactivateFailed, e),
  });
  const revokeMutation = useMutation({
    mutationFn: (u: AdminUser) => revokeAllSessions(u.id),
    onMutate: (u) => setBusyId(u.id),
    onSettled: () => setBusyId(null),
    onSuccess: (r, u) => settle(COPY.revoked(u.name, r.revoked)),
    onError: (e) => notify.fail(COPY.revokeFailed, e),
  });

  const confirm = (title: string, body: string, label: string, run: () => void) =>
    modals.openConfirmModal({
      title,
      children: <Text size="sm">{body}</Text>,
      labels: { confirm: label, cancel: 'Batal' },
      confirmProps: { color: 'orange' },
      onConfirm: run,
    });

  // AD-17 applies here too: a sole project manager gets the warning instead of the dialog.
  const deactivate = (user: AdminUser) =>
    void unlessSoleManager(
      user,
      'deactivate',
      () =>
        confirm(COPY.deactivateTitle(user.name), COPY.deactivateBody, COPY.deactivateConfirm, () =>
          deactivateMutation.mutate(user),
        ),
      setBusyId,
    );

  const revokeSessions = (user: AdminUser) =>
    confirm(COPY.revokeTitle(user.name), COPY.revokeBody, COPY.revokeConfirm, () =>
      revokeMutation.mutate(user),
    );

  return { deactivate, revokeSessions, busyId };
}
