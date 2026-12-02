import type { TaskLabel } from '@server/metrics/types';
import { usePmLabels } from '~/lib/pm-labels';
import { LabelBadge } from './LabelBadge';

/** Chip for the single extra state of a task row (terlambat, tertahan, ...); "today" is a group, not a label (M13). */
export function TaskLabelChip({ label }: { label: TaskLabel }) {
  const { taskLabel } = usePmLabels();
  return <LabelBadge spec={taskLabel[label]} />;
}
