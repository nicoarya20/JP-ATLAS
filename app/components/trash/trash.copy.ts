/**
 * Indonesian copy of the Trash page and of "Hapus proyek", now in the `trash` dictionary; components
 * read it through `useT('trash')`. The retention length is never typed here: it is
 * `METRICS.TRASH_RETENTION_DAYS`, the number the purge uses.
 */
import { METRICS } from '@server/metrics/config';
import { trashId } from '~/i18n/trash.id';
import type { TrashTab } from '~/lib/trash-api';

const DAYS = METRICS.TRASH_RETENTION_DAYS;

export const TRASH_PAGE_COPY = {
  ...trashId.page,
  description: trashId.page.description(DAYS),
  summary: (items: number) => trashId.page.summary(items, DAYS),
} as const;

/** Empty state per tab; an empty "Semua" says what the Trash is for. */
export const TRASH_EMPTY_COPY: Record<TrashTab, { title: string; description: string }> = {
  ...trashId.empty,
  all: { ...trashId.empty.all, description: trashId.empty.all.description(DAYS) },
};

export const TRASH_BLOCKED_COPY = trashId.blocked;
export const TRASH_ROW_COPY = trashId.row;
export const TRASH_ACTION_COPY = trashId.action;
export const TRASH_CONFIRM_COPY = trashId.confirm;
export const TRASH_PURGE_COPY = trashId.purge;
