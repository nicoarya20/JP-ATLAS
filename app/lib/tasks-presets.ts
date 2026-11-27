/**
 * Quick filters of the project Tugas tab (audit P-02, decision 28 Nov 2026): Semua / Tugas saya /
 * Terlambat. Each is a shortcut for URL filters that already exist (`orang`, `tenggat`), so a link
 * still means the same list; "Menunggu diperiksa saya" waits for the review flow (S4).
 */
import { dueApplies } from './tasks-filter-slugs';
import { PERSON_ME, TASK_FILTER_PARAMS, type TaskFilters } from './tasks-filters';
import type { FilterPatch } from './use-url-filters';

export const TASK_PRESETS = ['semua', 'saya', 'terlambat'] as const;
export type TaskPreset = (typeof TASK_PRESETS)[number];

const OVERDUE = 'terlambat';

/**
 * The preset the filters match, or null when Orang and Tenggat say something else (another person,
 * "Hari ini", or "Saya" and "Terlambat" together): then no preset is shown as selected.
 */
export function presetOf(f: Pick<TaskFilters, 'orang' | 'tenggat'>): TaskPreset | null {
  if (f.orang === null && f.tenggat === null) return 'semua';
  if (f.orang === PERSON_ME && f.tenggat === null) return 'saya';
  if (f.orang === null && f.tenggat === OVERDUE) return 'terlambat';
  return null;
}

/**
 * URL patch of a preset. It sets only Orang and Tenggat, so search, priority and sort stay; for
 * Terlambat a finished-status chip goes back to Aktif, because a done task is never overdue.
 */
export function presetPatch(preset: TaskPreset, f: Pick<TaskFilters, 'status'>): FilterPatch {
  const P = TASK_FILTER_PARAMS;
  if (preset === 'saya') return { [P.person]: PERSON_ME, [P.due]: null };
  if (preset === 'semua') return { [P.person]: null, [P.due]: null };
  return {
    [P.person]: null,
    [P.due]: OVERDUE,
    ...(dueApplies(f.status) ? {} : { [P.status]: null }),
  };
}

/** Narrows a SegmentedControl value back to a preset. */
export const isTaskPreset = (v: string): v is TaskPreset =>
  (TASK_PRESETS as readonly string[]).includes(v);
