import { Alert, Button, Checkbox, Group, PasswordInput, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { FiInfo } from 'react-icons/fi';
import { authClient } from '~/lib/auth-client';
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
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [revokeOthers, setRevokeOthers] = useState(true);
  const nextError =
    next && next.length < MIN_LEN
      ? `Minimal ${MIN_LEN} karakter`
      : next && next === current
        ? 'Harus berbeda dari kata sandi saat ini'
        : null;
  const confirmError = confirm && confirm !== next ? 'Konfirmasi tidak sama' : null;
  const ready = current && next && confirm && !nextError && !confirmError;

  const change = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.changePassword({
        currentPassword: current,
        newPassword: next,
        revokeOtherSessions: revokeOthers,
      });
      if (error) throw new Error(error.message ?? 'Kata sandi saat ini salah');
    },
    onSuccess: () => {
      setCurrent('');
      setNext('');
      setConfirm('');
      notifications.show({
        color: 'teal',
        message: revokeOthers
          ? 'Kata sandi diubah. Perangkat lain telah dikeluarkan.'
          : 'Kata sandi diubah.',
      });
      onChanged();
    },
    onError: (e: Error) =>
      notifications.show({ color: 'red', title: 'Gagal mengubah kata sandi', message: e.message }),
  });

  if (loading) {
    return (
      <SettingsCard title="Kata sandi" description="Keamanan masuk dengan email dan kata sandi.">
        <Text size="sm" c="dimmed">
          Memuat…
        </Text>
      </SettingsCard>
    );
  }

  if (!hasPassword) {
    return (
      <SettingsCard title="Kata sandi" description="Keamanan masuk dengan email dan kata sandi.">
        <Alert color="blue" variant="light" icon={<FiInfo size="1.25em" />}>
          Akun ini masuk lewat provider eksternal dan belum punya kata sandi. Untuk menambahkan
          password, hubungi admin.
        </Alert>
      </SettingsCard>
    );
  }

  return (
    <SettingsCard
      title="Kata sandi"
      description="Ubah kata sandi secara berkala. Minimal 8 karakter."
    >
      <Stack gap="sm" maw={420}>
        <PasswordInput
          label="Kata sandi saat ini"
          value={current}
          onChange={(e) => setCurrent(e.currentTarget.value)}
          autoComplete="current-password"
          required
        />
        <PasswordInput
          label="Kata sandi baru"
          value={next}
          onChange={(e) => setNext(e.currentTarget.value)}
          autoComplete="new-password"
          error={nextError}
          required
        />
        <PasswordInput
          label="Ulangi kata sandi baru"
          value={confirm}
          onChange={(e) => setConfirm(e.currentTarget.value)}
          autoComplete="new-password"
          error={confirmError}
          required
        />
        <Checkbox
          label="Keluarkan semua perangkat lain setelah ganti"
          checked={revokeOthers}
          onChange={(e) => setRevokeOthers(e.currentTarget.checked)}
        />
      </Stack>
      <Group justify="flex-end">
        <Text size="xs" c="dimmed" flex={1}>
          Sesi di perangkat ini tetap masuk.
        </Text>
        <Button onClick={() => change.mutate()} loading={change.isPending} disabled={!ready}>
          Ubah kata sandi
        </Button>
      </Group>
    </SettingsCard>
  );
}
