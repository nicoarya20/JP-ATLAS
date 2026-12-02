import { Alert, Box } from '@mantine/core';
import { capMessage } from '@server/access/capabilities';
import { requireUser } from '@server/guard';
import { resolveLocale } from '@server/locale.loader';
import { toPrincipal } from '@server/project/membership.query';
import { listProjectMembers } from '@server/project/project.query';
import { requestClock } from '@server/task/task.clock';
import { getTaskDetail } from '@server/task/task-detail.query';
import { loadTaskKinds, loadTaskPhases } from '@server/task/task-form.query';
import { useEffect, useState } from 'react';
import { FiLock } from 'react-icons/fi';
import { data, useLocation } from 'react-router';
import { TaskForm } from '~/components/tasks/TaskForm';
import { taskCopy, useTaskCopy } from '~/components/tasks/task-copy';
import { taskFieldErrors, toTaskPatch } from '~/components/tasks/task-form';
import { editTaskValues } from '~/components/tasks/task-form-edit';
import { useTaskActions } from '~/components/tasks/useTaskActions';
import { BackLink } from '~/components/ui/BackLink';
import { PageContainer } from '~/components/ui/PageContainer';
import { PageHeader } from '~/components/ui/PageHeader';
import { metaMessages } from '~/i18n';
import { cameFromTask, useLeaveForm } from '~/lib/tasks-return';
import type { Route } from './+types/task-edit';

const TASK_NUMBER = /^\d+$/;

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: `${metaMessages('tasks', matches).meta.edit} — Simple PM` }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const locale = await resolveLocale(request);
  const copy = taskCopy(locale);
  const { NOT_FOUND_TEXT, TASK_FORM_COPY } = copy;
  if (!TASK_NUMBER.test(params.number)) throw data(NOT_FOUND_TEXT, { status: 404 });
  const principal = toPrincipal(actor);
  const clock = requestClock();
  const res = await getTaskDetail(principal, params.number, clock);
  if (!res.ok) throw data(NOT_FOUND_TEXT, { status: 404 });
  const { task } = res;
  const detail = `/app/tasks/${task.number}`;
  // The viewer can open the task (a hidden one was a 404 above), so a refusal gets its reason, not a 404.
  if (task.can.update !== true) {
    const reason = task.can.update
      ? capMessage(task.can.update, locale)
      : TASK_FORM_COPY.editForbidden;
    return data({ allowed: false as const, reason, detail }, { status: 403 });
  }
  const [members, kinds, phases] = await Promise.all([
    listProjectMembers(principal, task.project.id),
    loadTaskKinds([task.project.id]),
    loadTaskPhases([task.project.id]),
  ]);
  return {
    allowed: true as const,
    number: task.number,
    project: { id: task.project.id, name: task.project.name },
    kinds: kinds.get(task.project.id) ?? [],
    phases: phases.get(task.project.id) ?? [],
    members: members ?? [],
    initial: editTaskValues(task),
    viewer: { id: actor.user.id, name: actor.user.name },
    today: clock.today,
  };
}

export default function TaskEditPage({ loaderData }: Route.ComponentProps) {
  const { TASK_FORM_COPY } = useTaskCopy();

  if (!loaderData.allowed) {
    return (
      <PageContainer>
        <PageHeader
          title={TASK_FORM_COPY.editTitle}
          back={{ to: loaderData.detail, label: TASK_FORM_COPY.backToTask }}
        />
        <Alert color="gray" variant="light" icon={<FiLock size="1.25em" aria-hidden />}>
          {loaderData.reason}
        </Alert>
      </PageContainer>
    );
  }
  return <TaskEditContent loaderData={loaderData} />;
}

type EditData = Extract<Route.ComponentProps['loaderData'], { allowed: true }>;

function TaskEditContent({ loaderData }: { loaderData: EditData }) {
  const { TASK_FORM_COPY } = useTaskCopy();

  const { number, initial } = loaderData;
  const { update } = useTaskActions();
  const leave = useLeaveForm();
  const fromTask = cameFromTask(useLocation().state);
  const detail = `/app/tasks/${number}`;
  const [saved, setSaved] = useState(false);
  // Leave after the unsaved-changes guard re-rendered without its block: back to the detail entry the
  // form was opened from, else the form is replaced, so "← Kembali" never reopens the form (T-05).
  useEffect(() => {
    if (saved) leave(detail, fromTask);
  }, [saved, detail, fromTask, leave]);
  return (
    <PageContainer>
      <Box>
        <BackLink fallback={detail} label={TASK_FORM_COPY.backToTask} />
      </Box>
      <PageHeader title={TASK_FORM_COPY.editTitle} description={TASK_FORM_COPY.editDescription} />
      <TaskForm
        mode="edit"
        project={loaderData.project}
        kinds={loaderData.kinds}
        phases={loaderData.phases}
        initial={initial}
        initialMembers={loaderData.members}
        viewer={loaderData.viewer}
        today={loaderData.today}
        submitting={update.loading}
        cancelTo={detail}
        onSubmit={async (values) => {
          const patch = toTaskPatch(initial, values);
          // Nothing changed: go back without a write, so no empty activity or false "saved" toast.
          if (Object.keys(patch).length === 0) {
            setSaved(true);
            return null;
          }
          const res = await update.run({ ref: String(number), patch });
          if (res.ok) {
            setSaved(true);
            return null;
          }
          return taskFieldErrors(res.error) ?? {};
        }}
      />
    </PageContainer>
  );
}
