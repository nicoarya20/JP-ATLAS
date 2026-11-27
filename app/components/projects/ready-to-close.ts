/**
 * "Siap ditutup" (H-I5): a running project whose every task is done. Its condition may still say
 * Terlambat once the due date passed, because the frozen contract-v1 formula looks at dates; the UI
 * shows the missing "Selesai" mark instead, the same reading Beranda gives it (QC-04).
 */
import type { ProjectListItem } from '@server/project/project.dto';
import { FiCheckCircle } from 'react-icons/fi';
import type { PmLabel } from '~/lib/pm-labels';

type ReadyInput = Pick<ProjectListItem, 'status' | 'progress'>;

/** Running, with at least one task, and every task done; mirrors `isReadyToClose` of Beranda. */
export function isReadyToClose(p: ReadyInput): boolean {
  return p.status === 'active' && p.progress.total > 0 && p.progress.done === p.progress.total;
}

/** The condition the UI shows: none for a ready-to-close project, the server's one otherwise. */
export function presentedCondition<P extends ReadyInput & Pick<ProjectListItem, 'condition'>>(
  p: P,
): P['condition'] {
  return isReadyToClose(p) ? null : p.condition;
}

export const READY_COPY = {
  hint: 'Semua tugas selesai — tandai proyek Selesai',
  action: 'Tandai Selesai',
  confirmTitle: (name: string) => `Tandai proyek '${name}' Selesai?`,
  confirmBody:
    'Proyek akan berstatus Selesai dan tidak lagi dinilai terlambat. Status bisa diubah lagi lewat Ubah proyek.',
} as const;

/** Badge spec in the place of the condition pill: icon plus words, never colour alone. */
export const READY_LABEL = {
  label: 'Siap ditutup',
  icon: FiCheckCircle,
  color: 'ok',
} as const satisfies PmLabel;
