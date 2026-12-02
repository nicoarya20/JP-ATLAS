import { requireUser } from '@server/guard';
import { tServer } from '@server/i18n/translate';
import { resolveLocale } from '@server/locale.loader';
import { toPrincipal } from '@server/project/membership.query';
import { getProjectDetail } from '@server/project/project.query';
import { listProjectActivity } from '@server/project/project-activity.query';
import { data, useSearchParams } from 'react-router';
import { ActivityHistory } from '~/components/projects/history/ActivityHistory';
import {
  HISTORY_KIND_PARAM,
  HISTORY_PAGE_SIZE,
  type HistorySlug,
  kindOf,
  parseHistorySlug,
} from '~/components/projects/history/history-kind';
import { useActivityHistory } from '~/components/projects/history/useActivityHistory';
import { metaMessages } from '~/i18n';
import { toJson } from '~/lib/loader-json';
import type { ActivityPage } from '~/lib/project-deadline-api';
import type { Route } from './+types/activity';

export function meta({ loaderData, matches }: Route.MetaArgs) {
  const t = metaMessages('projects', matches).meta;
  return [{ title: `${t.activityOf(loaderData?.projectName ?? t.fallback)} — Simple PM` }];
}

// Loads and checks access itself: the layout loader runs in parallel and does not protect this one.
export async function loader({ request, params }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const principal = toPrincipal(actor);
  const locale = await resolveLocale(request);
  const project = await getProjectDetail(
    principal,
    params.projectId,
    new Date(),
    undefined,
    undefined,
    locale,
  );
  if (!project)
    throw data(tServer(locale, 'projects').notFound, { status: 404 });
  const slug = parseHistorySlug(new URL(request.url).searchParams);
  const page = await listProjectActivity(principal, project.id, {
    locale,
    limit: HISTORY_PAGE_SIZE,
    kind: kindOf(slug),
  });
  // The project loaded a moment ago, so a miss here is a race with a delete: same 404 as the layout.
  if (!page.ok)
    throw data(tServer(locale, 'projects').notFound, { status: 404 });
  return {
    projectId: project.id,
    projectName: project.name,
    slug,
    first: toJson<ActivityPage>(page.value),
  };
}

/** "Aktivitas" tab: the whole history of the project, newest first, with a kind filter (H-B12). */
export default function ProjectActivityPage({ loaderData }: Route.ComponentProps) {
  const { projectId, slug, first } = loaderData;
  const [, setSearchParams] = useSearchParams();
  const feed = useActivityHistory(projectId, kindOf(slug), first);
  const onSlug = (next: HistorySlug) =>
    setSearchParams(next === 'semua' ? {} : { [HISTORY_KIND_PARAM]: next }, { replace: true });
  return (
    <ActivityHistory
      projectId={projectId}
      slug={slug}
      onSlug={onSlug}
      items={feed.data.pages.flatMap((p) => p.items)}
      hasMore={feed.hasNextPage}
      loadingMore={feed.isFetchingNextPage}
      failed={feed.isFetchNextPageError}
      onMore={() => void feed.fetchNextPage()}
    />
  );
}
