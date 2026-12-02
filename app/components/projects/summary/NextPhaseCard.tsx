/** "Tahapan & milestone berikutnya" card of the Ringkasan tab: stepper, running phase, next milestone. */
import { Anchor, Group, Paper, Progress, Stack, Text } from '@mantine/core';
import type { IsoDate } from '@server/metrics/types';
import type { ProjectPlan } from '@server/project/project-plan.query';
import { FiFlag, FiLayers } from 'react-icons/fi';
import { Link } from 'react-router';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { EmptyState } from '~/components/ui/EmptyState';
import { useLocale, useT } from '~/i18n';
import { PhaseStepper } from './PhaseStepper';
import { currentPhaseLine, milestoneWhen, phasePercent } from './phase-view';

type Props = {
  projectId: string;
  plan: Pick<ProjectPlan, 'phases' | 'currentPhase' | 'nextMilestone'>;
  today: IsoDate;
  /** From the server's `can.update`: a manager gets a way to start planning from the empty state. */
  canPlan: boolean;
};

const phasesPath = (projectId: string) => `/app/projects/${encodeURIComponent(projectId)}/phases`;

function Milestone({ plan, today }: Pick<Props, 'plan' | 'today'>) {
  const locale = useLocale();
  const { nextPhase: NEXT_PHASE_COPY } = useT('projectSummary');
  const { nextMilestone: m } = plan;
  if (!m) {
    return (
      <Text size="sm" c="dimmed">
        {NEXT_PHASE_COPY.noMilestone}
      </Text>
    );
  }
  const when = milestoneWhen(m, today, locale);
  return (
    <Group gap="xs" wrap="nowrap" align="flex-start" miw={0}>
      <Text c={when.late ? 'danger' : undefined} lh={1.4}>
        <FiFlag size="1.25em" aria-hidden />
      </Text>
      {/* A summary line: the milestone title wraps in full rather than being cut short. */}
      <Text size="sm" miw={0} style={WRAP_ANYWHERE}>
        <Text span fw={600}>{`${NEXT_PHASE_COPY.milestoneLabel}: ${m.title}`}</Text>
        {' — '}
        <Text span c={when.late ? 'danger' : 'dimmed'}>
          {when.text}
        </Text>
      </Text>
    </Group>
  );
}

function Running({ plan }: Pick<Props, 'plan'>) {
  const locale = useLocale();
  const percent = plan.currentPhase ? phasePercent(plan.currentPhase) : null;
  return (
    <Stack gap={4}>
      <Text size="sm" fw={600}>
        {currentPhaseLine(plan.phases, plan.currentPhase, locale)}
      </Text>
      {percent !== null && (
        <Progress value={percent} color="blue" aria-label={`Kemajuan tahapan ${percent}%`} />
      )}
    </Stack>
  );
}

export function NextPhaseCard({ projectId, plan, today, canPlan }: Props) {
  const { nextPhase: NEXT_PHASE_COPY } = useT('projectSummary');
  const empty = plan.phases.length === 0;
  return (
    <Paper withBorder p="md">
      <Stack gap="sm">
        <Group gap="xs" wrap="nowrap" miw={0}>
          <FiLayers size="1.25em" aria-hidden />
          <Text fw={600}>{NEXT_PHASE_COPY.title}</Text>
        </Group>
        {empty ? (
          <EmptyState
            icon={FiLayers}
            title={NEXT_PHASE_COPY.empty}
            description={NEXT_PHASE_COPY.emptyHint}
            action={
              canPlan ? { label: NEXT_PHASE_COPY.addPhases, to: phasesPath(projectId) } : undefined
            }
          />
        ) : (
          <>
            <PhaseStepper phases={plan.phases} />
            <Running plan={plan} />
            <Milestone plan={plan} today={today} />
            <Anchor component={Link} to={phasesPath(projectId)} size="sm">
              {NEXT_PHASE_COPY.seeAll}
            </Anchor>
          </>
        )}
      </Stack>
    </Paper>
  );
}
