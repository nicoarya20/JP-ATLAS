import { Anchor, Box, Button, Divider, Group, Stack, Text } from '@mantine/core';
import type {
  HomeFocus as Focus,
  HomeCounters,
  HomeScheduleGroup,
  Widget,
} from '@server/home/home.dto';
import { FiAlertTriangle, FiCheckCircle, FiClock, FiUsers } from 'react-icons/fi';
import { Link } from 'react-router';
import { EmptyState } from '~/components/ui/EmptyState';
import { useT } from '~/i18n';
import { HomeFocusRow } from './HomeFocusRow';
import { HomeSection, type Retry } from './HomeSection';
import { HOME_LINKS } from './home.copy';

/** Display order of the groups; the server already sorts the rows, so a group is a run of them. */
const GROUP_ORDER: HomeScheduleGroup[] = ['overdue', 'today', 'tomorrow', 'week', 'later', 'none'];

type Props = {
  widget: Widget<Focus>;
  counters: Widget<HomeCounters>;
  today: string;
  retry: Retry;
};

function GroupHeading({ group }: { group: HomeScheduleGroup }) {
  const t = useT('home');
  return (
    <Group gap={4} c="dimmed" mb={4}>
      {group === 'overdue' && <FiAlertTriangle size="1.25em" aria-hidden />}
      {group === 'today' && <FiClock size="1.25em" aria-hidden />}
      <Text size="xs" fw={700} tt="uppercase">
        {t.focus.groups[group]}
      </Text>
    </Group>
  );
}

function Empty({ noProject }: { noProject: boolean }) {
  const t = useT('home');
  return noProject ? (
    <EmptyState icon={FiUsers} title={t.focus.noProjectTitle} description={t.focus.noProjectHint} />
  ) : (
    <EmptyState
      icon={FiCheckCircle}
      title={t.focus.empty}
      action={{ label: t.focus.emptyAction, to: HOME_LINKS.tasks }}
    />
  );
}

/** "My Focus": what to work on now by urgency, a button per task, and tasks waiting for my review. */
export function HomeFocus({ widget, counters, today, retry }: Props) {
  const t = useT('home');
  const noProject = counters.ok && counters.data.memberProjects === 0;
  return (
    <HomeSection title={t.focus.title} subtitle={t.focus.subtitle} widget={widget} retry={retry}>
      {(f) => {
        if (f.items.length === 0 && f.awaitingReview.length === 0) {
          return <Empty noProject={noProject} />;
        }
        return (
          <>
            {GROUP_ORDER.map((group) => {
              const rows = f.items.filter((task) => task.group === group);
              if (rows.length === 0) return null;
              return (
                <Box key={group}>
                  <GroupHeading group={group} />
                  {rows.map((task, i) => (
                    <Box key={task.id}>
                      {i > 0 && <Divider />}
                      <HomeFocusRow task={task} today={today} />
                    </Box>
                  ))}
                </Box>
              );
            })}
            {f.awaitingReview.length > 0 && (
              <Box>
                <Text size="xs" fw={700} tt="uppercase" c="dimmed" mb={4}>
                  {t.focus.waitingReview}
                </Text>
                <Stack gap={0}>
                  {f.awaitingReview.map((task, i) => (
                    <Box key={task.id}>
                      {i > 0 && <Divider />}
                      <Group justify="space-between" wrap="wrap" gap="xs" py="xs">
                        <Stack gap={4} miw={0} flex="1 1 14rem">
                          <Text fw={600}>{task.title}</Text>
                          <Text size="xs" c="dimmed">
                            {task.project.name}
                          </Text>
                        </Stack>
                        <Button
                          component={Link}
                          to={`/app/tasks/${task.number}`}
                          variant="light"
                          flex="0 0 auto"
                          aria-label={`${t.focus.review}: ${task.title}`}
                        >
                          {t.focus.review}
                        </Button>
                      </Group>
                    </Box>
                  ))}
                </Stack>
              </Box>
            )}
            <Anchor component={Link} to={HOME_LINKS.tasks} fw={600} size="sm">
              {[
                t.focus.all(f.total),
                f.awaitingReviewTotal > 0 ? t.focus.awaiting(f.awaitingReviewTotal) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Anchor>
          </>
        );
      }}
    </HomeSection>
  );
}
