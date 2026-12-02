/** Stage pieces (inside the project bar) and milestone diamonds (above it) of one timeline row. */
import { Box } from '@mantine/core';
import { Link } from 'react-router';
import { formatCalendarDate } from '~/components/ui/DateText';
import { useLocale, useT } from '~/i18n';
import type { PlacedMilestone, PlacedSegment } from './gantt-layout';
import {
  MILESTONE_SIZE_EM,
  milestoneStyle,
  milestoneTop,
  STAGE_LABEL_STYLE,
  scaledRem,
  stageHeight,
  stageLabelFits,
  stageStyle,
  stageTop,
} from './gantt-style';

/** A stage piece stays visible even when its phase is a single day. */
const STAGE_MIN_WIDTH_REM = 0.5;
const STAGE_RADIUS_EM = '0.2em';

/** Both kinds are links to the project like the bar, so a click on them never "misses" the row. */
type Props = { href: string };

export function GanttSegments({
  segments,
  color,
  href,
  timelineRem,
}: Props & { segments: PlacedSegment[]; color: string; timelineRem: number }) {
  const locale = useLocale();
  const { ganttPlan: GANTT_PLAN_COPY } = useT('projectParts');
  return (
    <>
      {segments.map((g) => {
        const label = GANTT_PLAN_COPY.stage(
          g.label,
          formatCalendarDate(g.startDate, locale),
          formatCalendarDate(g.dueDate, locale),
          GANTT_PLAN_COPY.status[g.status],
        );
        return (
          <Box
            key={g.id}
            component={Link}
            to={href}
            tabIndex={-1}
            aria-label={label}
            title={label}
            pos="absolute"
            left={`${g.leftPct}%`}
            w={`${g.widthPct}%`}
            miw={scaledRem(STAGE_MIN_WIDTH_REM)}
            top={stageTop()}
            h={stageHeight()}
            bdrs={STAGE_RADIUS_EM}
            display="flex"
            px="0.15em"
            // `stageStyle` paints the fill and edge that say done / running / not started, and
            // Mantine has no `z-index`, `align-items` or `overflow` prop (docs/ui-pola.md §3).
            style={{
              zIndex: 1,
              alignItems: 'center',
              overflow: 'hidden',
              ...stageStyle(g.status, color),
            }}
          >
            {/* The name as text when the piece is wide enough (H-B11); the link's aria-label
                already says it, so the chip is hidden from screen readers. */}
            {stageLabelFits(g.widthPct, timelineRem) && (
              <Box component="span" aria-hidden style={STAGE_LABEL_STYLE}>
                {g.label}
              </Box>
            )}
          </Box>
        );
      })}
    </>
  );
}

export function GanttMilestones({
  milestones,
  hasStages,
  href,
}: Props & { milestones: PlacedMilestone[]; hasStages: boolean }) {
  const locale = useLocale();
  const { ganttPlan: GANTT_PLAN_COPY } = useT('projectParts');
  return (
    <>
      {milestones.map((m) => {
        const date = formatCalendarDate(m.date, locale);
        const label = m.reached
          ? GANTT_PLAN_COPY.milestoneReached(m.label, date)
          : GANTT_PLAN_COPY.milestoneOpen(m.label, date);
        return (
          <Box
            key={m.id}
            component={Link}
            to={href}
            tabIndex={-1}
            aria-label={label}
            title={label}
            pos="absolute"
            left={`${m.leftPct}%`}
            top={milestoneTop(hasStages)}
            w={`${MILESTONE_SIZE_EM}em`}
            h={`${MILESTONE_SIZE_EM}em`}
            // A diamond is a square turned 45 degrees around its own centre; `milestoneStyle`
            // paints reached / not reached, and Mantine has no `transform` or `z-index` prop.
            style={{
              transform: 'translate(-50%, -50%) rotate(45deg)',
              zIndex: 1,
              ...milestoneStyle(m.reached),
            }}
          />
        );
      })}
    </>
  );
}
