import type { ProjectStatus, TaskStatus } from '@server/pm/enums';
import { usePmLabels } from '~/lib/pm-labels';
import { LabelBadge } from './LabelBadge';

/** Badge for a task or project status, always icon plus text (R05 §3.4 #8). */
export function StatusBadge({ status }: { status: TaskStatus | ProjectStatus }) {
  const { projectStatus, taskStatus } = usePmLabels();
  // The two tables only share `canceled`, which reads the same in both, so one lookup serves tasks and projects.
  const labels = { ...projectStatus, ...taskStatus };
  return <LabelBadge spec={labels[status]} />;
}
