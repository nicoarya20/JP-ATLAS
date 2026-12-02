import { Alert, Box } from '@mantine/core';
import { aiAvailable } from '@server/ai/ai.resolve';
import { requireUser } from '@server/guard';
import { resolveLocale } from '@server/locale.loader';
import { toPrincipal } from '@server/project/membership.query';
import { getProjectDetail, listProjectMembers, listProjects } from '@server/project/project.query';
import { requestClock } from '@server/task/task.clock';
import { listTaskFormProjects } from '@server/task/task-form.query';
import { useCallback } from 'react';
import { FiLock } from 'react-icons/fi';
import { data, useNavigate } from 'react-router';
import type { SavedTask } from '~/components/tasks/TaskCreateForm';
import { TaskCreateModes } from '~/components/tasks/TaskCreateModes';
import { defaultKindId, workersOf } from '~/components/tasks/TaskForm';
import { taskCopy, useTaskCopy } from '~/components/tasks/task-copy';
import { newTaskValues } from '~/components/tasks/task-form';
import { BackLink } from '~/components/ui/BackLink';
import { PageContainer } from '~/components/ui/PageContainer';
import { PageHeader } from '~/components/ui/PageHeader';
import { metaMessages } from '~/i18n';
import type { Route } from './+types/task-new';

const LIST_PATH = '/app/tasks';

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: `${metaMessages('tasks', matches).meta.create} — Simple PM` }];
}

const forbidden = (reason: string) => data({ allowed: false as const, reason }, { status: 403 });

export async function loader({ request }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const copy = taskCopy(await resolveLocale(request));
  const principal = toPrincipal(actor);
  const clock = requestClock();
  const asked = new URL(request.url).searchParams.get('proyek');
  const projects = await listTaskFormProjects(principal);
  const preset = asked ? projects.find((p) => p.id === asked) : undefined;
  if (asked && !preset) {
    // A project the viewer can see but not write (Pemantau, PM outside it) gets the reason; a
    // hidden or unknown id is ignored like a blank `?proyek=`, so nothing leaks about it.
    const detail = await getProjectDetail(principal, asked, clock.now);
    if (detail) return forbidden(copy.TASK_FORM_COPY.viewerOnly);
  }
  if (projects.length === 0) {
    // Seeing projects without writing any (Pemantau, PM outside them) is "only viewing"; seeing none
    // is Q5: a task always belongs to a project, so someone outside every project cannot create one.
    const visible = await listProjects(principal, {
      scope: 'all',
      limit: 1,
      offset: 0,
      now: clock.now,
    });
    return forbidden(
      visible.total > 0 ? copy.TASK_FORM_COPY.viewerOnly : copy.PAGE_COPY.createBlocked,
    );
  }
  const start = preset ?? (projects.length === 1 ? projects[0] : undefined);
  const members = start ? ((await listProjectMembers(principal, start.id)) ?? []) : undefined;
  const meWorks = members ? workersOf(members).some((m) => m.userId === actor.user.id) : false;
  const initial = newTaskValues(start?.id ?? null, meWorks ? actor.user.id : null);
  return {
    allowed: true as const,
    // "Tulis saja ✦" needs a provider key; without one the page opens on "Isi form" (A1 answers 503 otherwise).
    aiEnabled: await aiAvailable('task_draft'),
    projects,
    initial: { ...initial, kindId: start ? defaultKindId(start.kinds) : null },
    members,
    viewer: { id: actor.user.id, name: actor.user.name },
    today: clock.today,
    // Cancel returns to where the form was opened from: the project's Tugas tab, or the task list.
    cancelTo: preset ? `/app/projects/${encodeURIComponent(preset.id)}/tasks` : LIST_PATH,
  };
}

export default function TaskNewPage({ loaderData }: Route.ComponentProps) {
  const { TASK_FORM_COPY } = useTaskCopy();

  const navigate = useNavigate();
  const back = { to: LIST_PATH, label: TASK_FORM_COPY.back };
  // A stable callback: the form reports once per save, and a new function each render would re-run its effect.
  // The new task replaces the form, so "← Kembali" on it returns to the list, not an empty form (T-05).
  const toDetail = useCallback(
    (saved: SavedTask) => navigate(`/app/tasks/${saved.number}`, { replace: true }),
    [navigate],
  );

  if (!loaderData.allowed) {
    return (
      <PageContainer>
        <PageHeader title={TASK_FORM_COPY.title} back={back} />
        <Alert color="gray" variant="light" icon={<FiLock size="1.25em" aria-hidden />}>
          {loaderData.reason}
        </Alert>
      </PageContainer>
    );
  }
  return (
    <PageContainer>
      <Box>
        <BackLink fallback={back.to} label={back.label} />
      </Box>
      <PageHeader title={TASK_FORM_COPY.title} description={TASK_FORM_COPY.description} />
      <TaskCreateModes
        aiEnabled={loaderData.aiEnabled}
        projects={loaderData.projects}
        initialValues={loaderData.initial}
        initialMembers={loaderData.members}
        viewer={loaderData.viewer}
        today={loaderData.today}
        cancelTo={loaderData.cancelTo}
        onSubmitted={toDetail}
      />
    </PageContainer>
  );
}
