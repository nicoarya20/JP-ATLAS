import { Alert, Button, Group, Stack, Text, Title } from '@mantine/core';
import { requireUser } from '@server/guard';
import { tServer } from '@server/i18n/translate';
import { resolveLocale } from '@server/locale.loader';
import type { ProjectMemberRole } from '@server/pm/enums';
import { releasesTasks } from '@server/project/member-release.rules';
import { toPrincipal } from '@server/project/membership.query';
import type { ProjectMemberItem } from '@server/project/project.dto';
import { getProjectDetail, listProjectMembers } from '@server/project/project.query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FiAlertCircle, FiUserPlus } from 'react-icons/fi';
import { data } from 'react-router';
import { AddMemberModal } from '~/components/projects/AddMemberModal';
import { ChangeRoleModal } from '~/components/projects/ChangeRoleModal';
import type { MemberBusy } from '~/components/projects/MemberCard';
import { MemberTable } from '~/components/projects/MemberTable';
import { openTasksOrUnknown } from '~/components/projects/member-open-tasks';
import { useProjectActions } from '~/components/projects/useProjectActions';
import { metaMessages, useT } from '~/i18n';
import { toJson } from '~/lib/loader-json';
import { fetchProjectMembers, type PickerPerson, projectKeys } from '~/lib/projects-api';
import type { Route } from './+types/members';

export function meta({ matches }: Route.MetaArgs) {
  const t = metaMessages('projects', matches).meta;
  return [{ title: `${t.members} — Simple PM` }];
}

// Loads and checks access itself: the layout loader runs in parallel and does not protect this one.
export async function loader({ request, params }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  const principal = toPrincipal(actor);
  const [project, members] = await Promise.all([
    getProjectDetail(principal, params.projectId, new Date()),
    listProjectMembers(principal, params.projectId),
  ]);
  if (!project || !members)
    throw data(tServer(await resolveLocale(request), 'projects').notFound, { status: 404 });
  return {
    projectId: project.id,
    // Managing members is part of managing the project; the page never compares a role.
    canManage: project.can.update === true,
    meId: principal.id,
    members: toJson<ProjectMemberItem[]>(members),
  };
}

/** "Anggota" tab: list, add, change role and remove (both T2 through `confirmAction`). */
export default function ProjectMembersPage({ loaderData }: Route.ComponentProps) {
  const { members: MEMBERS_COPY } = useT('projectMembers');
  const { projectId, canManage, meId } = loaderData;
  const actions = useProjectActions();
  const [adding, setAdding] = useState(false);
  const [roleOf, setRoleOf] = useState<ProjectMemberItem | null>(null);
  const [target, setTarget] = useState<NonNullable<MemberBusy>>();
  const members = useQuery({
    queryKey: projectKeys.members(projectId),
    queryFn: () => fetchProjectMembers(projectId),
    initialData: loaderData.members,
  });
  // True while the open-task count for the dialog loads, so the row button already spins.
  const [counting, setCounting] = useState(false);
  const saving =
    target?.action === 'remove' ? actions.removeMember.loading : actions.changeRole.loading;
  const busy: MemberBusy = target && (saving || counting) ? target : null;
  /** The dialog's member, with the open tasks the change would release when it releases any (TD-01). */
  const ref = async (m: ProjectMemberItem, next: ProjectMemberRole | null) => {
    const base = { userId: m.userId, name: m.name };
    if (!releasesTasks(m.role, next)) return base;
    setCounting(true);
    try {
      return { ...base, openTasks: await openTasksOrUnknown(projectId, m.userId) };
    } finally {
      setCounting(false);
    }
  };
  const add = async (person: PickerPerson, role: ProjectMemberRole) =>
    (
      await actions.addMember.run({
        id: projectId,
        member: { userId: person.id, role },
        name: person.name,
      })
    ).ok;

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-start" wrap="wrap">
        <Stack gap={4}>
          <Title order={2} size="h3">
            {MEMBERS_COPY.title}
          </Title>
          <Text c="dimmed">{MEMBERS_COPY.description}</Text>
        </Stack>
        {canManage && (
          <Button
            leftSection={<FiUserPlus size="1.25em" aria-hidden />}
            onClick={() => setAdding(true)}
          >
            {MEMBERS_COPY.add}
          </Button>
        )}
      </Group>
      {members.isError && (
        <Alert color="danger" icon={<FiAlertCircle size="1.25em" aria-hidden />}>
          {MEMBERS_COPY.loadFailed}
        </Alert>
      )}
      <MemberTable
        members={members.data}
        canManage={canManage}
        meId={meId}
        onChangeRole={setRoleOf}
        onRemove={async (m) => {
          setTarget({ userId: m.userId, action: 'remove' });
          actions.removeMember.confirm(projectId, await ref(m, null));
        }}
        busy={busy}
      />
      {canManage && (
        <>
          <AddMemberModal
            projectId={projectId}
            opened={adding}
            loading={actions.addMember.loading}
            onClose={() => setAdding(false)}
            onAdd={add}
          />
          <ChangeRoleModal
            member={roleOf}
            onClose={() => setRoleOf(null)}
            onSubmit={async (m, role) => {
              setRoleOf(null);
              setTarget({ userId: m.userId, action: 'changeRole' });
              actions.changeRole.confirm(projectId, await ref(m, role), role);
            }}
          />
        </>
      )}
    </Stack>
  );
}
