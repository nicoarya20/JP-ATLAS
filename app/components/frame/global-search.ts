/** What the desktop top bar's search offers for a term: "search it in <list>" first, then matching pages. Pure, no React. */
import type { NamespaceMessages } from '~/i18n';
import { shellId } from '~/i18n/shell.id';
import type { NavGroup } from './nav';

/** A list page that filters itself from a query-string parameter (e.g. `/app/projects?q=`). */
export type SearchScope = { label: string; path: string; param: string };

export type SearchTarget = { value: string; label: string; to: string };
export type SearchGroups = { group: string; items: SearchTarget[] }[];

/** Longest term forwarded to a list; matches the list searches' own limit. */
export const GLOBAL_SEARCH_MAX = 100;
/** Pages shown in the dropdown at once; the sidebar has the full list. */
export const GLOBAL_SEARCH_PAGE_LIMIT = 6;

/** Indonesian search copy, for tests; the top bar reads it through `useT('shell').search`. */
export const GLOBAL_SEARCH_COPY = shellId.search;

/** The term as it is sent: trimmed and capped, so the list receives what its own box would accept. */
export type SearchCopy = Pick<
  NamespaceMessages<'shell'>['search'],
  'groupSearch' | 'groupPages' | 'searchIn'
>;

export const searchTerm = (raw: string) => raw.trim().slice(0, GLOBAL_SEARCH_MAX);

function pageMatches(groups: NavGroup[], needle: string): SearchTarget[] {
  return groups
    .flatMap((g) => g.items)
    .filter(
      (i) =>
        needle === '' ||
        i.label.toLowerCase().includes(needle) ||
        (i.description ?? '').toLowerCase().includes(needle),
    )
    .slice(0, GLOBAL_SEARCH_PAGE_LIMIT)
    .map((i) => ({ value: `page:${i.to}`, label: i.label, to: i.to }));
}

/**
 * Dropdown groups for `raw`. With a term, each scope gets "Cari “term” di X" (Enter picks the first),
 * then the pages whose name or description matches; an empty box lists the pages only.
 */
export function searchTargets(
  raw: string,
  nav: NavGroup[],
  scopes: SearchScope[],
  copy: SearchCopy = GLOBAL_SEARCH_COPY,
): SearchGroups {
  const term = searchTerm(raw);
  const out: SearchGroups = [];
  if (term) {
    out.push({
      group: copy.groupSearch,
      items: scopes.map((s) => ({
        value: `search:${s.path}`,
        label: copy.searchIn(term, s.label),
        to: `${s.path}?${new URLSearchParams({ [s.param]: term })}`,
      })),
    });
  }
  const pages = pageMatches(nav, term.toLowerCase());
  if (pages.length > 0) out.push({ group: copy.groupPages, items: pages });
  return out;
}

/** Where a picked option goes; `undefined` for a value that is not in the groups. */
export function targetFor(value: string, groups: SearchGroups): string | undefined {
  for (const g of groups) {
    const hit = g.items.find((i) => i.value === value);
    if (hit) return hit.to;
  }
  return undefined;
}
