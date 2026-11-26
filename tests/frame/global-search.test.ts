/** Top-bar search targets: list searches first with the term in the URL, then matching pages. */
import { describe, expect, it } from 'bun:test';
import {
  GLOBAL_SEARCH_COPY,
  GLOBAL_SEARCH_MAX,
  GLOBAL_SEARCH_PAGE_LIMIT,
  searchTargets,
  targetFor,
} from '../../app/components/frame/global-search';
import { NAV_GROUPS, SEARCH_SCOPES } from '../../app/lib/app-nav';

const all = (raw: string) => searchTargets(raw, NAV_GROUPS, SEARCH_SCOPES);

describe('searchTargets', () => {
  it('lists pages only while the box is empty', () => {
    const groups = all('   ');
    expect(groups.map((g) => g.group)).toEqual([GLOBAL_SEARCH_COPY.groupPages]);
    expect(groups[0]?.items).toHaveLength(GLOBAL_SEARCH_PAGE_LIMIT);
  });

  it('offers each list search first, carrying the trimmed term in its own parameter', () => {
    const [search] = all('  atlas 100% ');
    expect(search?.group).toBe(GLOBAL_SEARCH_COPY.groupSearch);
    expect(search?.items.map((i) => i.to)).toEqual([
      '/app/projects?q=atlas+100%25',
      '/app/tasks?q=atlas+100%25',
    ]);
    expect(search?.items[0]?.label).toBe(GLOBAL_SEARCH_COPY.searchIn('atlas 100%', 'Proyek'));
  });

  it('matches pages by name or description, case-insensitively', () => {
    const pages = all('JADWAL').find((g) => g.group === GLOBAL_SEARCH_COPY.groupPages);
    // "Jadwal rapat dan acara tim." is the Events description.
    expect(pages?.items.map((i) => i.to)).toEqual(['/app/events']);
  });

  it('drops the pages group when nothing matches but still offers the list searches', () => {
    const groups = all('zzz-tidak-ada');
    expect(groups.map((g) => g.group)).toEqual([GLOBAL_SEARCH_COPY.groupSearch]);
  });

  it('caps the term at the list search limit', () => {
    const [search] = all('a'.repeat(GLOBAL_SEARCH_MAX + 20));
    const q = new URL(`http://x${search?.items[0]?.to}`).searchParams.get('q');
    expect(q).toHaveLength(GLOBAL_SEARCH_MAX);
  });
});

describe('targetFor', () => {
  it('resolves a picked value to its path and ignores unknown values', () => {
    const groups = all('proyek');
    expect(targetFor('page:/app/projects', groups)).toBe('/app/projects');
    expect(targetFor('search:/app/tasks', groups)).toBe('/app/tasks?q=proyek');
    expect(targetFor('page:/nowhere', groups)).toBeUndefined();
  });
});
