/**
 * "Hapus user permanen" dialog body (T3): the impact in plain words and the person's email typed
 * back before the red button wakes up. The server refuses a sole project manager anyway (G-04).
 */
import { Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import type { AdminUser } from '~/lib/admin-users-api';
import { canConfirmDelete } from '~/lib/profile-api';

export const DELETE_USER_COPY = {
  title: 'Hapus user permanen?',
  impact:
    'beserta sesi dan akun tertautnya akan dihapus permanen. Tindakan ini tidak bisa dibatalkan. Pertimbangkan memblokir bila hanya ingin menutup akses.',
  typeEmail: 'Ketik email orang ini untuk memastikan:',
  cancel: 'Batal',
  confirm: 'Hapus permanen',
} as const;

type Props = { user: AdminUser; onConfirm: () => void; onCancel: () => void };

export function DeleteUserForm({ user, onConfirm, onCancel }: Props) {
  const [typed, setTyped] = useState('');
  // Same rule as deleting your own account: case and outer spaces do not count, no password here.
  const ready = canConfirmDelete({ typed, email: user.email, needsPassword: false, password: '' });
  return (
    <Stack gap="sm">
      <Text size="sm">
        <strong>{user.name}</strong> ({user.email}) {DELETE_USER_COPY.impact}
      </Text>
      <TextInput
        label={DELETE_USER_COPY.typeEmail}
        value={typed}
        onChange={(e) => setTyped(e.currentTarget.value)}
        placeholder={user.email}
        inputMode="email"
        autoComplete="off"
        data-autofocus
      />
      <Group justify="flex-end" gap="xs" wrap="wrap">
        <Button variant="default" onClick={onCancel}>
          {DELETE_USER_COPY.cancel}
        </Button>
        <Button color="red" onClick={onConfirm} disabled={!ready}>
          {DELETE_USER_COPY.confirm}
        </Button>
      </Group>
    </Stack>
  );
}
