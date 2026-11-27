import { Alert, Box, Button, Stack } from '@mantine/core';
import { canCreateProject, projectListScope } from '@server/access/project.policy';
import { requireUser } from '@server/guard';
import { METRICS } from '@server/metrics/config';
import { isoDateIn } from '@server/metrics/dates';
import { toPrincipal } from '@server/project/membership.query';
import { listProjects } from '@server/project/project.query';
import { projectStats } from '@server/project/project-stats.query';
import { useEffect } from 'react';
import { FiAlertCircle, FiPlus } from 'react-icons/fi';
import { Link, useLocation } from 'react-router';
import { rememberProjectList } from '~/components/projects/list-return';
import {
  allProjectsHref,
  clearFiltersHref,
  emptyKind,
  ProjectEmpty,
} from '~/components/projects/ProjectEmpty';
import { ProjectFilters } from '~/components/projects/ProjectFilters';
import { ProjectResults } from '~/components/projects/ProjectResults';
import { ProjectStatTiles } from '~/components/projects/ProjectStatTiles';
import { mergeProjectPages } from '~/components/projects/project-pages';
import { LIST_COPY } from '~/components/projects/projects.copy';
import { PageContainer } from '~/components/ui/PageContainer';
import { PageHeader } from '~/components/ui/PageHeader';
import { toJson } from '~/lib/loader-json';
import { type ProjectPage, projectErrorMessage } from '~/lib/projects-api';
import {
  type ProjectFilters as Filters,
  hasProjectFilters,
  type ProjectListQuery,
  parseProjectFilters,
  toProjectQuery,
} from '~/lib/projects-filters';
import { useProjectPages, useProjectStats } from '~/lib/use-project-list';
import { useUrlFilters } from '~/lib/use-url-filters';
import type { Route } from './+types/projects';

const NEW_PROJECT_PATH = '/app/projects/new';

export function meta() {
  return [{ title: 'Proyek — Simple PM' }];
}

/** Always from the first page: "Tampilkan lebih banyak" appends later pages instead of jumping to one. */
const firstPageQuery = (f: Filters): ProjectListQuery => toProjectQuery({ ...f, hal: 1 });

export async function loader({ request }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const principal = toPrincipal(actor);
  const now = new Date();
  const query = firstPageQuery(parseProjectFilters(new URL(request.url).searchParams));
  const [{ items, total }, stats] = await Promise.all([
    listProjects(principal, {
      scope: query.scope,
      status: query.status,
      q: query.q,
      sort: query.sort,
      attention: query.perhatian === '1',
      withPlan: query.rencana === '1',
      limit: query.limit,
      offset: 0,
      now,
    }),
    projectStats(principal, query.scope, now),
  ]);
  return {
    query,
    first: toJson<ProjectPage>({ items, total, page: 1, limit: query.limit }),
    stats,
    // Both switches come from the server's policy, so the page never compares a role.
    canCreate: canCreateProject(principal).ok,
    canSeeAll: projectListScope(principal).kind === 'all',
    // "Today" is the server's, so "n hari lagi" matches the condition the server computed.
    today: isoDateIn(now, METRICS.TIME_ZONE),
    loadedAt: Date.now(),
  };
}

/** Filters only change the query string; react-query fetches, so the loader need not run again. */
export function shouldRevalidate({ currentUrl, nextUrl }: { currentUrl: URL; nextUrl: URL }) {
  return currentUrl.pathname !== nextUrl.pathname;
}

export default function ProjectsPage({ loaderData }: Route.ComponentProps) {
  const { filters, setFilters } = useUrlFilters(parseProjectFilters);
  const { search } = useLocation();
  // "Kembali ke daftar proyek" on a project brings these filters and this view back (PD-04).
  useEffect(() => rememberProjectList(search), [search]);
  const query = firstPageQuery(filters);
  const pages = useProjectPages(query, loaderData);
  const stats = useProjectStats(query.scope, loaderData);
  const list = pages.data?.pages ?? [];
  const items = mergeProjectPages(list);
  const total = list.at(-1)?.total ?? 0;
  const create = loaderData.canCreate && (
    <Button
      component={Link}
      to={NEW_PROJECT_PATH}
      leftSection={<FiPlus size="1.25em" aria-hidden />}
    >
      {LIST_COPY.create}
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader title={LIST_COPY.title} description={LIST_COPY.description} actions={create} />
      <ProjectStatTiles stats={stats.data} filters={filters} onChange={setFilters} />
      {/* Desktop: filters and results share one card on the canvas; phones keep the open layout. */}
      <Box
        bg={{ base: 'transparent', sm: 'var(--mantine-color-body)' }}
        bd={{ base: 'none', sm: '1px solid var(--jp-line)' }}
        bdrs={{ base: 0, sm: 'md' }}
        p={{ base: 0, sm: 'lg' }}
      >
        <Stack gap="lg">
          <ProjectFilters
            filters={filters}
            canSeeAll={loaderData.canSeeAll}
            onChange={setFilters}
          />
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
            today={loaderData.today}
            hasMore={pages.hasNextPage}
            loadingMore={pages.isFetchingNextPage}
            onMore={() => void pages.fetchNextPage()}
            empty={
              <ProjectEmpty
                kind={emptyKind(
                  hasProjectFilters(filters),
                  loaderData.canCreate,
                  filters.perhatian && filters.q.trim() === '',
                  loaderData.canSeeAll && filters.lingkup === 'saya',
                )}
                createTo={NEW_PROJECT_PATH}
                clearTo={clearFiltersHref(filters)}
                allTo={allProjectsHref(filters)}
              />
            }
          />
        </Stack>
      </Box>
    </PageContainer>
  );
}
