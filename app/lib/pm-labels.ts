/**
 * Plain-Indonesian labels, icons and colour tokens for project/task vocabulary (R11 §3.4 glossary).
 * Status, priority and condition always render icon + text, never colour alone (WCAG 1.4.1).
 */

import type { TaskLabel } from '@server/metrics/types';
import type {
  ProjectCondition,
  ProjectPriority,
  ProjectStatus,
  TaskStatus,
} from '@server/pm/enums';
import { useMemo } from 'react';
import type { IconType } from 'react-icons';
import {
  FiAlertOctagon,
  FiAlertTriangle,
  FiArrowDown,
  FiArrowUp,
  FiCheck,
  FiCheckCircle,
  FiCircle,
  FiClock,
  FiEdit3,
  FiEye,
  FiLoader,
  FiLock,
  FiMinus,
  FiMoon,
  FiPauseCircle,
  FiPlay,
  FiRotateCcw,
  FiUserCheck,
  FiXCircle,
} from 'react-icons/fi';
import { useLocale } from '~/i18n/locale.context';
import { NAMESPACES } from '~/i18n/registry';
import type { Locale } from '~/i18n/types';

/** What a badge needs: words, a shape and a colour token (`ok`/`warn`/`danger` come from the theme palette). */
export type PmLabel = { label: string; icon: IconType; color: string };

/** Task status, chosen by a person ("Menunggu diperiksa" = in review). */
export const TASK_STATUS_LABELS = {
  todo: { label: 'Belum dikerjakan', icon: FiCircle, color: 'gray' },
  in_progress: { label: 'Sedang dikerjakan', icon: FiLoader, color: 'blue' },
  in_review: { label: 'Menunggu diperiksa', icon: FiEye, color: 'grape' },
  done: { label: 'Selesai', icon: FiCheckCircle, color: 'ok' },
  canceled: { label: 'Dibatalkan', icon: FiXCircle, color: 'gray' },
} as const satisfies Record<TaskStatus, PmLabel>;

/** Project status; "Berjalan" is for projects only, tasks say "Sedang dikerjakan". */
export const PROJECT_STATUS_LABELS = {
  draft: { label: 'Draf', icon: FiEdit3, color: 'gray' },
  active: { label: 'Berjalan', icon: FiPlay, color: 'blue' },
  on_hold: { label: 'Ditunda', icon: FiPauseCircle, color: 'warn' },
  completed: { label: 'Selesai', icon: FiCheckCircle, color: 'ok' },
  canceled: { label: 'Dibatalkan', icon: FiXCircle, color: 'gray' },
} as const satisfies Record<ProjectStatus, PmLabel>;

/** Priority, shared by projects and tasks. */
export const PRIORITY_LABELS = {
  low: { label: 'Rendah', icon: FiArrowDown, color: 'gray' },
  medium: { label: 'Sedang', icon: FiMinus, color: 'blue' },
  high: { label: 'Tinggi', icon: FiArrowUp, color: 'warn' },
  critical: { label: 'Kritis', icon: FiAlertOctagon, color: 'danger' },
} as const satisfies Record<ProjectPriority, PmLabel>;

/** Condition is computed by the system (M13), unlike status which a person picks. */
export const CONDITION_LABELS = {
  on_track: { label: 'Lancar', icon: FiCheck, color: 'ok' },
  at_risk: { label: 'Perlu perhatian', icon: FiAlertTriangle, color: 'warn' },
  off_track: { label: 'Terlambat', icon: FiClock, color: 'danger' },
} as const satisfies Record<ProjectCondition, PmLabel>;

/** Extra states a task row can show next to its status ("Dibuka lagi" etc.). */
export const TASK_LABEL_LABELS = {
  overdue: { label: 'Terlambat', icon: FiClock, color: 'danger' },
  awaiting_my_review: { label: 'Menunggu diperiksa saya', icon: FiUserCheck, color: 'grape' },
  blocked: { label: 'Tertahan', icon: FiLock, color: 'warn' },
  stale: { label: 'Mandek', icon: FiMoon, color: 'gray' },
  reopened: { label: 'Dibuka lagi', icon: FiRotateCcw, color: 'warn' },
} as const satisfies Record<TaskLabel, PmLabel>;

/** Order a list row picks its single label from (R03: most urgent first). */
export const TASK_LABEL_PRIORITY: readonly TaskLabel[] = [
  'overdue',
  'awaiting_my_review',
  'blocked',
  'stale',
  'reopened',
];

type Texts = Record<string, string>;
/** Same keys, icons and colours as `base`, with the label text taken from `texts`. */
function localised<T extends Record<string, PmLabel>>(
  base: T,
  texts: Texts,
): Record<keyof T, PmLabel> {
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => [
      key,
      { ...value, label: texts[key] ?? value.label },
    ]),
  ) as Record<keyof T, PmLabel>;
}

/**
 * The label maps above in one language. Components call `usePmLabels()`; the constants stay as the
 * Indonesian source for code without a hook. SSR-safe: the language comes from the render context.
 */
export function pmLabels(locale: Locale) {
  const t = NAMESPACES.common[locale];
  return {
    taskStatus: localised(TASK_STATUS_LABELS, t.taskStatus),
    projectStatus: localised(PROJECT_STATUS_LABELS, t.projectStatus),
    priority: localised(PRIORITY_LABELS, t.priority),
    condition: localised(CONDITION_LABELS, t.condition),
    taskLabel: localised(TASK_LABEL_LABELS, t.taskLabel),
  };
}

/** Status, priority, condition and task-label badges in the language of the page. */
export function usePmLabels() {
  const locale = useLocale();
  return useMemo(() => pmLabels(locale), [locale]);
}
