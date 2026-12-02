/**
 * Body of the "Hapus permanen" dialog (QC-12, T3): the impact, the name typed back exactly, and the
 * red button that stays off until it matches. On success the Trash list and its tab counts reload;
 * an item that is already gone (404/409) also reloads the list and closes the dialog.
 */
import { Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CANCEL_LABEL } from '~/components/ui/confirmAction';
import { useLocale, useT } from '~/i18n';
import { ApiError } from '~/lib/http';
import { purgeTrashItem, type TrashItem, trashKeys } from '~/lib/trash-api';
import { useApiMutation } from '~/lib/use-api-mutation';
import { purgeDialogText, purgeName, purgeNameMatches } from './trash-purge';

/** Statuses that mean the row changed under the user: nothing left to retry in this dialog. */
const GONE_STATUSES: ReadonlySet<number> = new Set([404, 409]);

export function PurgeForm({ item, onClose }: { item: TrashItem; onClose: () => void }) {
  const TRASH_PURGE_COPY = useT('trash').purge;
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState('');
  const name = purgeName(item);
  const reloadTrash = () => queryClient.invalidateQueries({ queryKey: trashKeys.all });
  const purge = useApiMutation({
    mutationFn: () => purgeTrashItem(item),
    successMessage: TRASH_PURGE_COPY.done(name),
    errorTitle: TRASH_PURGE_COPY.failed,
    onSuccess: async () => {
      onClose();
      await reloadTrash();
    },
    onError: (error) => {
      if (error instanceof ApiError && GONE_STATUSES.has(error.status)) {
        onClose();
        void reloadTrash();
      }
    },
  });
  const ready = purgeNameMatches(typed, name);
  return (
    <Stack gap="sm">
      <Text size="sm">{purgeDialogText(item, locale).impact}</Text>
      <Text size="sm" fw={600}>
        {TRASH_PURGE_COPY.irreversible}
      </Text>
      <Text size="sm">
        {TRASH_PURGE_COPY.typeName} <strong>{name}</strong>
      </Text>
      <TextInput
        aria-label={TRASH_PURGE_COPY.inputLabel}
        value={typed}
        onChange={(e) => setTyped(e.currentTarget.value)}
        placeholder={name}
        autoComplete="off"
        data-autofocus
      />
      <Group justify="flex-end" gap="xs" wrap="wrap">
        <Button variant="default" onClick={onClose} disabled={purge.loading}>
          {CANCEL_LABEL}
        </Button>
        <Button
          color="danger"
          loading={purge.loading}
          disabled={!ready}
          onClick={() => void purge.run(undefined)}
        >
          {TRASH_PURGE_COPY.confirm}
        </Button>
      </Group>
    </Stack>
  );
}
