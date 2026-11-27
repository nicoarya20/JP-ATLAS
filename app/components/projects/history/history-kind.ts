/** The `?jenis=` filter of the history page: Indonesian slugs in the URL, the API's kinds behind them. */
import type { ActivityKind } from '@server/project/project-activity.query';

export const HISTORY_KIND_PARAM = 'jenis';
/** Rows per request; the page is the full log, so bigger than the Ringkasan card. */
export const HISTORY_PAGE_SIZE = 25;

export const HISTORY_SLUGS = ['semua', 'proyek', 'tugas', 'anggota'] as const;
export type HistorySlug = (typeof HISTORY_SLUGS)[number];

// "Semua" asks for `all` explicitly: the API without a kind reads only the project log (H-I3).
const KIND_OF: Record<HistorySlug, ActivityKind> = {
  semua: 'all',
  proyek: 'project',
  tugas: 'tasks',
  anggota: 'members',
};

/** Slug from the URL; anything unknown (typo, old link) is "semua". */
export function parseHistorySlug(sp: URLSearchParams): HistorySlug {
  const v = sp.get(HISTORY_KIND_PARAM);
  return HISTORY_SLUGS.find((s) => s === v) ?? 'semua';
}

/** The API kind for a slug. */
export const kindOf = (slug: HistorySlug): ActivityKind => KIND_OF[slug];

/** Address of the history page of `projectId` for `slug` ("semua" keeps the address clean). */
export function historyHref(projectId: string, slug: HistorySlug = 'semua'): string {
  const base = `/app/projects/${encodeURIComponent(projectId)}/activity`;
  return slug === 'semua' ? base : `${base}?${HISTORY_KIND_PARAM}=${slug}`;
}
