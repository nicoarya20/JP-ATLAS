/** PD-03: pages loaded by "Tampilkan lebih banyak" never show a project twice. */
import { describe, expect, it } from 'bun:test';
import { mergeProjectPages } from '../../app/components/projects/project-pages';

const page = (...ids: string[]) => ({ items: ids.map((id) => ({ id, name: `Proyek ${id}` })) });

describe('mergeProjectPages', () => {
  it('keeps every project of the loaded pages in order', () => {
    expect(mergeProjectPages([page('P4', 'P3'), page('P2', 'P1')]).map((p) => p.id)).toEqual([
      'P4',
      'P3',
      'P2',
      'P1',
    ]);
  });

  it('drops a project that moved into the next page while the list was open', () => {
    // The audit case: after page 1 another person edited a project, so page 2 repeated P3.
    const merged = mergeProjectPages([page('P4', 'P3'), page('P3', 'P2')]);
    expect(merged.map((p) => p.id)).toEqual(['P4', 'P3', 'P2']);
  });

  it('is empty without pages', () => {
    expect(mergeProjectPages([])).toEqual([]);
  });
});
