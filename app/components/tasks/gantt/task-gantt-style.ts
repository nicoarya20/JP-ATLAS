/** Look of a task on the timeline: status colour, the late outline and the shape per kind of row. */
import type { TaskStatus } from '@server/pm/enums';
import type { CSSProperties } from 'react';
import { filled, light } from '~/components/projects/gantt-style';
import { TASK_STATUS_LABELS } from '~/lib/pm-labels';
import type { TaskListItem } from '~/lib/tasks-api';

/** Sizes in em so they follow the user's text scale. */
export const BAR_HEIGHT_EM = '1.5em';
export const DIAMOND_SIZE_EM = '1em';
export const BAR_RADIUS_EM = '0.25em';
const BORDER_PX = 2;
/** The late outline is thicker than a status edge, so it reads even next to the red today line. */
const LATE_BORDER_PX = 3;
export const TODAY_LINE_PX = 2;
export const ROW_MIN_HEIGHT_REM = 3.5;

/** The server's "Terlambat" label; the client never decides lateness from its own clock. */
export const isLate = (task: Pick<TaskListItem, 'labels'>) => task.labels.includes('overdue');

export const statusColor = (status: TaskStatus) => TASK_STATUS_LABELS[status].color;

/**
 * Fill and edge of a bar: light status fill with a solid status edge; a finished task is solid, a
 * canceled one hollow and dashed (readable without colour); a late one gets the thick red edge.
 */
export function barStyle(task: Pick<TaskListItem, 'status' | 'labels'>): CSSProperties {
  const color = statusColor(task.status);
  const edge = isLate(task)
    ? `${LATE_BORDER_PX}px solid ${filled('danger')}`
    : `${BORDER_PX}px ${task.status === 'canceled' ? 'dashed' : 'solid'} ${filled(color)}`;
  const background =
    task.status === 'done'
      ? filled(color)
      : task.status === 'canceled'
        ? 'var(--mantine-color-body)'
        : light(color);
  return { background, border: edge };
}

/** A start-only stub: the same fill, its right end open (dashed and faded) since no due date ends it. */
export function startStubStyle(task: Pick<TaskListItem, 'status' | 'labels'>): CSSProperties {
  const base = barStyle(task);
  return {
    ...base,
    borderRightStyle: 'dashed',
    maskImage: 'linear-gradient(to right, black 60%, transparent)',
  };
}

/** The due-only diamond: solid status colour, outlined red when late. */
export function diamondStyle(task: Pick<TaskListItem, 'status' | 'labels'>): CSSProperties {
  const color = statusColor(task.status);
  return {
    background: filled(color),
    border: isLate(task) ? `${LATE_BORDER_PX}px solid ${filled('danger')}` : 'none',
  };
}
