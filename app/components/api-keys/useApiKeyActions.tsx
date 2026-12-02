import { Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useT } from '~/i18n';
import { type ApiKeyRow, adminKeyClient, type KeyClient } from '~/lib/api-keys-api';

export type Reveal = { key: string; row: ApiKeyRow; rotatedFrom?: ApiKeyRow };
export type CreatePreset = { name?: string; scopes?: string[] };
export type FormState =
  | { mode: 'create'; preset?: CreatePreset }
  | { mode: 'edit'; row: ApiKeyRow };

const ADMIN_QUERY_KEYS = ['api-keys', 'api-keys-stats', 'api-key-usage'];

/**
 * Toggle / rotate / revoke / delete with confirmation, feedback, and cache
 * invalidation. `client` selects admin vs personal endpoints; `queryKeys` are
 * the react-query roots to refresh afterwards.
 */
export function useApiKeyActions(client: KeyClient = adminKeyClient, queryKeys = ADMIN_QUERY_KEYS) {
  const qc = useQueryClient();
  const t = useT('apiKeys').actions;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const invalidate = () =>
    Promise.all(queryKeys.map((k) => qc.invalidateQueries({ queryKey: [k] })));
  const fail = (title: string) => (e: Error) =>
    notifications.show({ color: 'red', title, message: e.message });
  const ok = (message: string) => notifications.show({ color: 'teal', message });

  const toggle = useMutation({
    mutationFn: (k: ApiKeyRow) => client.update(k.id, { enabled: !k.enabled }),
    onMutate: (k) => setBusyId(k.id),
    onSettled: () => setBusyId(null),
    onSuccess: async (row) => {
      await invalidate();
      ok(row.enabled ? t.toggledOn(row.name ?? '') : t.toggledOff(row.name ?? ''));
    },
    onError: fail(t.toggleFailed),
  });
  const rotate = useMutation({
    mutationFn: (k: ApiKeyRow) => client.rotate(k.id),
    onMutate: (k) => setBusyId(k.id),
    onSettled: () => setBusyId(null),
    onSuccess: async (r) => {
      await invalidate();
      setReveal({ key: r.key, row: r.row, rotatedFrom: r.old });
    },
    onError: fail(t.rotateFailed),
  });
  const revoke = useMutation({
    mutationFn: (k: ApiKeyRow) => client.revoke(k.id),
    onMutate: (k) => setBusyId(k.id),
    onSettled: () => setBusyId(null),
    onSuccess: async (row) => {
      await invalidate();
      ok(t.revoked(row.name ?? ''));
    },
    onError: fail(t.revokeFailed),
  });
  const remove = useMutation({
    mutationFn: (k: ApiKeyRow) => client.remove(k.id),
    onMutate: (k) => setBusyId(k.id),
    onSettled: () => setBusyId(null),
    onSuccess: async (_r, k) => {
      await invalidate();
      ok(t.deleted(k.name ?? ''));
    },
    onError: fail(t.deleteFailed),
  });

  const onToggle = (k: ApiKeyRow) => {
    if (!k.enabled) return toggle.mutate(k);
    modals.openConfirmModal({
      title: t.disableTitle(k.name ?? ''),
      children: <Text size="sm">{t.disableBody}</Text>,
      labels: { confirm: t.disableConfirm, cancel: t.cancel },
      confirmProps: { color: 'orange' },
      onConfirm: () => toggle.mutate(k),
    });
  };
  const onRotate = (k: ApiKeyRow) =>
    modals.openConfirmModal({
      title: t.rotateTitle(k.name ?? ''),
      children: <Text size="sm">{t.rotateBody}</Text>,
      labels: { confirm: t.rotateConfirm, cancel: t.cancel },
      onConfirm: () => rotate.mutate(k),
    });
  const onRevoke = (k: ApiKeyRow) =>
    modals.openConfirmModal({
      title: t.revokeTitle(k.name ?? ''),
      children: <Text size="sm">{t.revokeBody}</Text>,
      labels: { confirm: t.revokeConfirm, cancel: t.cancel },
      confirmProps: { color: 'red' },
      onConfirm: () => revoke.mutate(k),
    });
  const onDelete = (k: ApiKeyRow) =>
    modals.openConfirmModal({
      title: t.deleteTitle(k.name ?? ''),
      children: (
        <Text size="sm">
          {t.deleteBodyBefore}
          <strong>{t.deleteBodyEmphasis}</strong>
          {t.deleteBodyAfter}
        </Text>
      ),
      labels: { confirm: t.deleteConfirm, cancel: t.cancel },
      confirmProps: { color: 'red' },
      onConfirm: () => remove.mutate(k),
    });

  return {
    busyId,
    form,
    openCreate: (preset?: CreatePreset) => setForm({ mode: 'create', preset }),
    onEdit: (row: ApiKeyRow) => setForm({ mode: 'edit', row }),
    closeForm: () => setForm(null),
    reveal,
    setReveal,
    closeReveal: () => setReveal(null),
    onToggle,
    onRotate,
    onRevoke,
    onDelete,
    invalidate,
  };
}
