/** Quick filters of the project Tugas tab (audit P-02): each preset is a patch of existing URL filters. */
import { describe, expect, it } from 'bun:test';
import { dueApplies } from '../app/lib/tasks-filter-slugs';
import {
  DEFAULT_TASK_FILTERS,
  PERSON_ME,
  parseTaskFilters,
  type TaskFilters,
} from '../app/lib/tasks-filters';
import { isTaskPreset, presetOf, presetPatch, TASK_PRESETS } from '../app/lib/tasks-presets';
import { mergeFilterParams } from '../app/lib/use-url-filters';

const filters = (over: Partial<TaskFilters> = {}): TaskFilters => ({
  ...DEFAULT_TASK_FILTERS,
  ...over,
});
/** Applies a preset to a URL the way the tab does, then reads the filters back. */
const apply = (url: string, preset: (typeof TASK_PRESETS)[number]) => {
  const sp = new URLSearchParams(url);
  const next = mergeFilterParams(sp, presetPatch(preset, parseTaskFilters(sp)));
  return { params: next.toString(), filters: parseTaskFilters(next) };
};

describe('presetOf', () => {
  it('reads the three presets from Orang and Tenggat', () => {
    expect(presetOf(filters())).toBe('semua');
    expect(presetOf(filters({ orang: PERSON_ME }))).toBe('saya');
    expect(presetOf(filters({ tenggat: 'terlambat' }))).toBe('terlambat');
  });

  it('lights no preset when the filters say something else', () => {
    expect(presetOf(filters({ orang: 'u-9' }))).toBeNull();
    expect(presetOf(filters({ tenggat: 'hari-ini' }))).toBeNull();
    expect(presetOf(filters({ orang: PERSON_ME, tenggat: 'terlambat' }))).toBeNull();
  });
});

describe('presetPatch', () => {
  it('Tugas saya sets orang=saya and clears the due date', () => {
    const r = apply('tenggat=hari-ini', 'saya');
    expect(r.params).toBe('orang=saya');
    expect(presetOf(r.filters)).toBe('saya');
  });

  it('Terlambat sets tenggat=terlambat and clears the person', () => {
    const r = apply('orang=u-9', 'terlambat');
    expect(r.params).toBe('tenggat=terlambat');
    expect(presetOf(r.filters)).toBe('terlambat');
  });

  it('Semua clears both and leaves a clean address', () => {
    expect(apply('orang=saya&tenggat=terlambat', 'semua').params).toBe('');
  });

  it('keeps search, priority, sort and an open status chip', () => {
    const r = apply('q=keramik&prioritas=tinggi&urut=prioritas&status=dikerjakan', 'terlambat');
    expect(r.filters).toEqual(
      filters({
        q: 'keramik',
        prioritas: ['tinggi'],
        urut: 'prioritas',
        status: 'dikerjakan',
        tenggat: 'terlambat',
      }),
    );
  });

  it('Terlambat on a finished-status chip goes back to Aktif, since a done task is never overdue', () => {
    const r = apply('status=selesai', 'terlambat');
    expect(r.filters.status).toBe(DEFAULT_TASK_FILTERS.status);
    expect(r.filters.tenggat).toBe('terlambat');
    // The fallback status must itself allow the due filter, or the preset would read back as null.
    expect(dueApplies(DEFAULT_TASK_FILTERS.status)).toBe(true);
  });

  it('only knows the three presets of the wireframe for now', () => {
    expect([...TASK_PRESETS]).toEqual(['semua', 'saya', 'terlambat']);
    expect(isTaskPreset('saya')).toBe(true);
    expect(isTaskPreset('menunggu-diperiksa')).toBe(false);
  });
});
