/** The full history as an infinite query per kind: the SSR page seeds the first page, "Muat lebih banyak" reads the next. */
import type { ActivityKind } from '@server/project/project-activity.query';
import { useInfiniteQuery } from '@tanstack/react-query';
import { type ActivityPage, deadlineKeys, fetchActivity } from '~/lib/project-deadline-api';
import { HISTORY_PAGE_SIZE } from './history-kind';

export function useActivityHistory(
  projectId: string,
  kind: ActivityKind | null,
  first: ActivityPage,
) {
  return useInfiniteQuery({
    queryKey: deadlineKeys.history(projectId, kind),
    queryFn: ({ pageParam }) =>
      fetchActivity(projectId, {
        cursor: pageParam,
        limit: HISTORY_PAGE_SIZE,
        ...(kind ? { kind } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    initialData: { pages: [first], pageParams: [null] },
  });
}
