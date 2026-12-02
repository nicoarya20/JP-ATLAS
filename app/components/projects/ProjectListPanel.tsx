/** The card under the stat tiles on `/app/projects`: filters, the load error, and the results or empty state. */
import { Alert, Box, Stack, Text } from '@mantine/core';
import type { ComponentProps } from 'react';
import { FiAlertCircle } from 'react-icons/fi';
import { useT } from '~/i18n';
import { projectErrorMessage } from '~/lib/projects-api';
import {
  type ProjectFilters as Filters,
  ganttHidesSettled,
  hasProjectFilters,
} from '~/lib/projects-filters';
import type { useProjectPages } from '~/lib/use-project-list';
import { allProjectsHref, clearFiltersHref, emptyKind, ProjectEmpty } from './ProjectEmpty';
import { ProjectFilters } from './ProjectFilters';
import { ProjectResults } from './ProjectResults';
import { mergeProjectPages } from './project-pages';

type Props = {
  filters: Filters;
  onChange: ComponentProps<typeof ProjectFilters>['onChange'];
  pages: ReturnType<typeof useProjectPages>;
  canSeeAll: boolean;
  canCreate: boolean;
  /** The server's "today", so "n hari lagi" matches the condition the server computed. */
  today: string;
  createTo: string;
};

export function ProjectListPanel({
  filters,
  onChange,
  pages,
  canSeeAll,
  canCreate,
  today,
  createTo,
}: Props) {
  const { gantt: GANTT_COPY, list: LIST_COPY } = useT('projects');
  const list = pages.data?.pages ?? [];
  const items = mergeProjectPages(list);
  const total = list.at(-1)?.total ?? 0;
  return (
    // Desktop: filters and results share one card on the canvas; phones keep the open layout.
    <Box
      bg={{ base: 'transparent', sm: 'var(--mantine-color-body)' }}
      bd={{ base: 'none', sm: '1px solid var(--jp-line)' }}
      bdrs={{ base: 0, sm: 'md' }}
      p={{ base: 0, sm: 'lg' }}
    >
      <Stack gap="lg">
        <ProjectFilters filters={filters} canSeeAll={canSeeAll} onChange={onChange} />
        {ganttHidesSettled(filters) && (
          <Text size="sm" c="dimmed">
            {GANTT_COPY.settledHidden}
          </Text>
        )}
        {pages.isError && (
          <Alert
            color="red"
            variant="light"
            title={LIST_COPY.loadFailed}
            icon={<FiAlertCircle size="1.25em" aria-hidden />}
          >
            {projectErrorMessage(pages.error)}
          </Alert>
        )}
        <ProjectResults
          view={filters.tampilan}
          items={items}
          total={total}
          today={today}
          hasMore={pages.hasNextPage}
          loadingMore={pages.isFetchingNextPage}
          onMore={() => void pages.fetchNextPage()}
          empty={
            <ProjectEmpty
              kind={emptyKind(
                hasProjectFilters(filters),
                canCreate,
                filters.perhatian && filters.q.trim() === '',
                canSeeAll && filters.lingkup === 'saya',
              )}
              createTo={createTo}
              clearTo={clearFiltersHref(filters)}
              allTo={allProjectsHref(filters)}
            />
          }
        />
      </Stack>
    </Box>
  );
}
