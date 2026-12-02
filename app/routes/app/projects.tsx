import { Button } from '@mantine/core';
import { canCreateProject, projectListScope } from '@server/access/project.policy';
import { requireUser } from '@server/guard';
import { resolveLocale } from '@server/locale.loader';
import { METRICS } from '@server/metrics/config';
import { isoDateIn } from '@server/metrics/dates';
import { toPrincipal } from '@server/project/membership.query';
import { listProjects } from '@server/project/project.query';
import { projectStats } from '@server/project/project-stats.query';
import { useEffect } from 'react';
import { FiPlus } from 'react-icons/fi';
import { Link, useLocation } from 'react-router';
import { rememberProjectList } from '~/components/projects/list-return';
import { ProjectListPanel } from '~/components/projects/ProjectListPanel';
import { ProjectStatTiles } from '~/components/projects/ProjectStatTiles';
import { PageContainer } from '~/components/ui/PageContainer';
import { PageHeader } from '~/components/ui/PageHeader';
import { metaMessages, useT } from '~/i18n';
import { toJson } from '~/lib/loader-json';
import type { ProjectPage } from '~/lib/projects-api';
import {
  type ProjectFilters as Filters,
  type ProjectListQuery,
  parseProjectFilters,
  toProjectQuery,
} from '~/lib/projects-filters';
import { useProjectPages, useProjectStats } from '~/lib/use-project-list';
import { useUrlFilters } from '~/lib/use-url-filters';
import type { Route } from './+types/projects';

const NEW_PROJECT_PATH = '/app/projects/new';

export function meta({ matches }: Route.MetaArgs) {
  const t = metaMessages('projects', matches).meta;
  return [{ title: `${t.list} — Simple PM` }];
}

/** Always from the first page: "Tampilkan lebih banyak" appends later pages instead of jumping to one. */
const firstPageQuery = (f: Filters): ProjectListQuery => toProjectQuery({ ...f, hal: 1 });

export async function loader({ request }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const principal = toPrincipal(actor);
  const now = new Date();
  const locale = await resolveLocale(request);
  const query = firstPageQuery(parseProjectFilters(new URL(request.url).searchParams));
  const [{ items, total, nextCursor }, stats] = await Promise.all([
    listProjects(principal, {
      scope: query.scope,
      status: query.status,
      q: query.q,
      sort: query.sort,
      attention: query.perhatian === '1',
      withPlan: query.rencana === '1',
      openOnly: query.terbuka === '1',
      limit: query.limit,
      offset: 0,
      now,
      locale,
    }),
    projectStats(principal, query.scope, now),
  ]);
  return {
    query,
    first: toJson<ProjectPage>({ items, total, page: 1, limit: query.limit, nextCursor }),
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
  const { list: LIST_COPY } = useT('projects');
  const { filters, setFilters } = useUrlFilters(parseProjectFilters);
  const { search } = useLocation();
  // "Kembali ke daftar proyek" on a project brings these filters and this view back (PD-04).
  useEffect(() => rememberProjectList(search), [search]);
  const query = firstPageQuery(filters);
  const pages = useProjectPages(query, loaderData);
  const stats = useProjectStats(query.scope, loaderData);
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
      <ProjectListPanel
        filters={filters}
        onChange={setFilters}
        pages={pages}
        canSeeAll={loaderData.canSeeAll}
        canCreate={loaderData.canCreate}
        today={loaderData.today}
        createTo={NEW_PROJECT_PATH}
      />
    </PageContainer>
  );
}
