/** Data hooks of the project list page: the paged projects ("Tampilkan lebih banyak") and the headline counts. */
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  fetchProjectStats,
  fetchProjects,
  type ProjectPage,
  type ProjectStats,
  projectKeys,
} from './projects-api';
import type { ProjectListQuery } from './projects-filters';

/** What the loader already fetched, so the first render needs no request. */
export type ProjectListSeed = {
  query: ProjectListQuery;
  first: ProjectPage;
  stats: ProjectStats;
  loadedAt: number;
};

const loadedCount = (pages: ProjectPage[]) => pages.reduce((n, p) => n + p.items.length, 0);

export function useProjectPages(query: ProjectListQuery, seed: ProjectListSeed) {
  // The SSR page only seeds the cache for the exact query the loader ran.
  const seeded = JSON.stringify(query) === JSON.stringify(seed.query);
  return useInfiniteQuery({
    queryKey: projectKeys.list(query),
    queryFn: ({ pageParam }) => fetchProjects({ ...query, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (loadedCount(all) < last.total ? last.page + 1 : undefined),
    initialData: seeded ? { pages: [seed.first], pageParams: [1] } : undefined,
    initialDataUpdatedAt: seed.loadedAt,
    placeholderData: keepPreviousData,
  });
}

/** Counts follow the scope only; any project write invalidates them with `projectKeys.all`. */
export function useProjectStats(scope: ProjectListQuery['scope'], seed: ProjectListSeed) {
  return useQuery({
    queryKey: projectKeys.stats(scope),
    queryFn: () => fetchProjectStats(scope),
    initialData: scope === seed.query.scope ? seed.stats : undefined,
    initialDataUpdatedAt: seed.loadedAt,
    placeholderData: keepPreviousData,
  });
}
