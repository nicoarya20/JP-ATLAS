import { Alert, Button, Checkbox, Group, PasswordInput, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { FiInfo } from 'react-icons/fi';
import { useT } from '~/i18n';
import { authClient } from '~/lib/auth-client';
import { authErrorText } from '~/lib/auth-error';
import { SettingsCard } from '../settings/SettingsParts';

const MIN_LEN = 8;

/** Change password (credential accounts only); optionally sign out other devices. */
export function PasswordCard({
  hasPassword,
  loading = false,
  onChanged,
}: {
  hasPassword: boolean;
  /** Linked accounts are still loading, so "has a password" is not known yet. */
  loading?: boolean;
  onChanged: () => void;
}) {
  const t = useT('security').password;
  const common = useT('security').common;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [revokeOthers, setRevokeOthers] = useState(true);
  const nextError =
    next && next.length < MIN_LEN
      ? t.minLength(MIN_LEN)
      : next && next === current
        ? t.mustDiffer
        : null;
  const confirmError = confirm && confirm !== next ? t.mismatch : null;
  const ready = current && next && confirm && !nextError && !confirmError;

  const change = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.changePassword({
        currentPassword: current,
        newPassword: next,
        revokeOtherSessions: revokeOthers,
      });
      if (error) throw new Error(authErrorText(error, t.wrongCurrent));
    },
    onSuccess: () => {
      setCurrent('');
      setNext('');
      setConfirm('');
      notifications.show({
        color: 'teal',
        message: revokeOthers ? t.changedAndRevoked : t.changed,
      });
      onChanged();
    },
    onError: (e: Error) =>
      notifications.show({ color: 'red', title: t.changeFailed, message: e.message }),
  });

  if (loading) {
    return (
      <SettingsCard title={t.title} description={t.descriptionLocked}>
        <Text size="sm" c="dimmed">
          {common.loading}
        </Text>
      </SettingsCard>
    );
  }

  if (!hasPassword) {
    return (
      <SettingsCard title={t.title} description={t.descriptionLocked}>
        <Alert color="blue" variant="light" icon={<FiInfo size="1.25em" />}>
          {t.external}
        </Alert>
      </SettingsCard>
    );
  }

  return (
    <SettingsCard title={t.title} description={t.description}>
      <Stack gap="sm" maw={420}>
        <PasswordInput
          label={t.current}
          value={current}
          onChange={(e) => setCurrent(e.currentTarget.value)}
          autoComplete="current-password"
          required
        />
        <PasswordInput
          label={t.new}
          value={next}
          onChange={(e) => setNext(e.currentTarget.value)}
          autoComplete="new-password"
          error={nextError}
          required
        />
        <PasswordInput
          label={t.repeat}
          value={confirm}
          onChange={(e) => setConfirm(e.currentTarget.value)}
          autoComplete="new-password"
          error={confirmError}
          required
        />
        <Checkbox
          label={t.revokeOthers}
          checked={revokeOthers}
          onChange={(e) => setRevokeOthers(e.currentTarget.checked)}
        />
      </Stack>
      <Group justify="flex-end">
        <Text size="xs" c="dimmed" flex={1}>
          {t.keepThisDevice}
        </Text>
        <Button onClick={() => change.mutate()} loading={change.isPending} disabled={!ready}>
          {t.submit}
        </Button>
      </Group>
    </SettingsCard>
  );
}
