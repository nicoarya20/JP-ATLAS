/**
 * "Hapus permanen" on a Trash card (QC-12): present only when the item answers `can.purge`
 * (Admin/Super-admin), greyed out with the reason while impersonating, and it opens the T3 dialog.
 */
import { Box, Button, Tooltip } from '@mantine/core';
import { modals } from '@mantine/modals';
import { FiTrash2 } from 'react-icons/fi';
import { getActiveLocale, useT } from '~/i18n';
import type { TrashItem } from '~/lib/trash-api';
import { PurgeForm } from './PurgeForm';
import { purgeControl, purgeDialogText } from './trash-purge';

/** Opens the T3 dialog for `item`; nothing is deleted until the name is typed and confirmed. */
export function openPurgeModal(item: TrashItem) {
  const id = modals.open({
    title: purgeDialogText(item, getActiveLocale()).title,
    children: <PurgeForm item={item} onClose={() => modals.close(id)} />,
  });
}

type Props = {
  item: TrashItem;
  /** Screen-reader name that says which row is deleted for good. */
  ariaLabel: string;
  /** A restore is running on this or another card; one write at a time. */
  busy: boolean;
};

export function PurgeAction({ item, ariaLabel, busy }: Props) {
  const TRASH_PURGE_COPY = useT('trash').purge;
  const control = purgeControl(item.can.purge);
  if (!control.show) return null;
  const button = (
    <Button
      variant="outline"
      color="danger"
      leftSection={<FiTrash2 size="1.25em" aria-hidden />}
      aria-label={ariaLabel}
      w={{ base: '100%', sm: 'auto' }}
      disabled={control.reason !== null || busy}
      onClick={() => openPurgeModal(item)}
    >
      {TRASH_PURGE_COPY.button}
    </Button>
  );
  if (!control.reason) return button;
  return (
    <Tooltip label={control.reason} multiline maw={280}>
      {/* A disabled button fires no pointer events; the box carries the tooltip. */}
      <Box w={{ base: '100%', sm: 'auto' }}>{button}</Box>
    </Tooltip>
  );
}
