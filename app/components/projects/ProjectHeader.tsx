/** Project detail header (⑧): name, status, condition (active only), lead, due date, extend button, ⋯ menu and notes. */
import { Alert, Button, Group, Stack, Text, Title } from '@mantine/core';
import type { IsoDate } from '@server/metrics/types';
import type { ProjectStatus } from '@server/pm/enums';
import type { ProjectDetail } from '@server/project/project.dto';
import type { ReactNode } from 'react';
import { FiArrowLeft, FiClock, FiInfo } from 'react-icons/fi';
import { Link } from 'react-router';
import { ConditionPill } from '~/components/pm/ConditionPill';
import { StatusBadge } from '~/components/pm/StatusBadge';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { DateText } from '~/components/ui/DateText';
import { useT } from '~/i18n';
import { PROJECT_STATUS_LABELS } from '~/lib/pm-labels';
import { useProjectListHref } from './list-return';
import { ReadyToCloseAlert } from './ReadyToCloseAlert';
import { isReadyToClose, presentedCondition } from './ready-to-close';
import { DeadlineBadge } from './summary/DeadlineBadge';
import { openExtendDeadlineModal } from './summary/ExtendDeadlineModal';
import { canExtendDeadline } from './summary/header-caps';
import { ProjectMenu } from './summary/ProjectMenu';

/** Statuses that get the Q12 note: work is over or paused, yet tasks may still be added. */
const CLOSED_STATUSES: readonly ProjectStatus[] = ['completed', 'canceled', 'on_hold'];

export type ProjectHeaderData = Pick<
  ProjectDetail,
  | 'id'
  | 'name'
  | 'status'
  | 'condition'
  | 'lead'
  | 'dueDate'
  | 'can'
  | 'taskCounts'
  | 'extensionCount'
  | 'conditionOverride'
  | 'progress'
>;

/**
 * The condition is only meaningful while the project runs (the server already nulls it otherwise),
 * and a running project whose every task is done shows "Siap ditutup" instead (H-I5).
 */
export function shownCondition(p: Pick<ProjectDetail, 'status' | 'condition' | 'progress'>) {
  return p.status === 'active' ? presentedCondition(p) : null;
}

/** Read-only for watchers and non-member PMs (D10): neither may change the project nor add tasks. */
export function isReadOnly(p: Pick<ProjectDetail, 'can'>): boolean {
  return p.can.update !== true && p.can.createTask !== true;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Group gap="xs" wrap="nowrap" miw={0}>
      <Text size="sm" c="dimmed" flex="0 0 auto">
        {`${label}:`}
      </Text>
      {children}
    </Group>
  );
}

type Props = { project: ProjectHeaderData; today: IsoDate };

export function ProjectHeader({ project, today }: Props) {
  const { banner: BANNER_COPY, header: HEADER_COPY, lead: LABEL_LEAD } = useT('projects');
  const {
    extend: EXTEND_COPY,
    override: OVERRIDE_COPY,
    reasonLine: REASON_LINE_COPY,
  } = useT('projectSummary');
  const condition = shownCondition(project);
  const ready = isReadyToClose(project);
  const closed = CLOSED_STATUSES.includes(project.status);
  // A ready-to-close project is not "terlambat n hari": only the Selesai mark is missing.
  const settled = project.status === 'completed' || project.status === 'canceled' || ready;
  const { dueDate } = project;
  const listHref = useProjectListHref();
  return (
    <Stack gap="sm">
      {/* Always the list, never `navigate(-1)`: from a tab, "back" would otherwise land on the
          previous tab. The list's last filters and view come back with it (PD-04). */}
      <Button
        component={Link}
        to={listHref}
        variant="subtle"
        size="sm"
        px="xs"
        // Mantine has no `align-self` style prop, and aligning the Stack would move every child.
        style={{ alignSelf: 'flex-start' }}
        leftSection={<FiArrowLeft size="1.25em" aria-hidden />}
      >
        {HEADER_COPY.back}
      </Button>
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
        <Group gap="sm" wrap="wrap" align="center" miw={0} flex={1}>
          {/* The page title of a detail page: 32 px like every PageHeader page (K-1), and it
              wraps in full rather than being truncated (K-5) - at 32 px a long project name
              overflows more easily, not less. */}
          <Title order={1} miw={0} style={WRAP_ANYWHERE}>
            {project.name}
          </Title>
          <StatusBadge status={project.status} />
          {condition && <ConditionPill condition={condition.level} />}
        </Group>
        <Group gap="xs" wrap="wrap" justify="flex-end">
          {/* Ready to close: the suggestion below replaces the push to extend (Ubah proyek keeps it). */}
          {canExtendDeadline(project) && dueDate && !ready && (
            <Button
              variant="light"
              leftSection={<FiClock size="1.25em" aria-hidden />}
              onClick={() =>
                openExtendDeadlineModal({ projectId: project.id, currentDue: dueDate })
              }
            >
              {EXTEND_COPY.open}
            </Button>
          )}
          <ProjectMenu project={project} today={today} />
        </Group>
      </Group>

      {condition?.reason && (
        <Text size="sm" c="dimmed">
          {`${REASON_LINE_COPY.why}: ${condition.reason}`}
          {project.conditionOverride &&
            ` (${OVERRIDE_COPY.badge(project.conditionOverride.setByName)})`}
        </Text>
      )}

      {ready && <ReadyToCloseAlert project={project} />}

      <Group gap="lg" wrap="wrap">
        <Fact label={LABEL_LEAD}>
          <Text size="sm" fw={500} truncate>
            {project.lead?.name ?? HEADER_COPY.noLead}
          </Text>
        </Fact>
        <Fact label={HEADER_COPY.due}>
          {dueDate ? (
            <DateText value={dueDate} mode="due" today={today} settled={settled} />
          ) : (
            <Text size="sm">{HEADER_COPY.noDue}</Text>
          )}
          <DeadlineBadge projectId={project.id} count={project.extensionCount} />
        </Fact>
      </Group>

      {closed && (
        <Alert color="gray" variant="light" icon={<FiInfo size="1.25em" aria-hidden />}>
          {BANNER_COPY.closed(PROJECT_STATUS_LABELS[project.status].label)}
        </Alert>
      )}
      {isReadOnly(project) && (
        <Alert color="blue" variant="light" icon={<FiInfo size="1.25em" aria-hidden />}>
          {BANNER_COPY.readOnly}
        </Alert>
      )}
    </Stack>
  );
}
