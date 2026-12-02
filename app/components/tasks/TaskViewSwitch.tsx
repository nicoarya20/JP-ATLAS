/**
 * "Tabel / Kanban / Gantt" switch of the task list (Tampilan Tugas); the value lives in the URL
 * (`?tampilan=`, default Tabel left out). Every option shows an icon and a word, never an icon alone.
 */
import type { IconType } from 'react-icons';
import { FiBarChart2, FiColumns, FiList } from 'react-icons/fi';
import { ViewToggle } from '~/components/ui/ViewToggle';
import { taskViewsId } from '~/i18n/taskViews.id';
import { TASK_VIEWS, type TaskView } from '~/lib/tasks-view';
import { useTaskCopy } from './task-copy';

/** The words of the switch in Indonesian; the component reads them in the page language. */
export const TASK_VIEW_COPY = taskViewsId.view;

const ICONS: Record<TaskView, IconType> = { tabel: FiList, kanban: FiColumns, gantt: FiBarChart2 };

type Props = { value: TaskView; onChange: (view: TaskView) => void };

export function TaskViewSwitch({ value, onChange }: Props) {
  const { TASK_VIEW_COPY: COPY } = useTaskCopy();
  const options = TASK_VIEWS.map((v) => ({ value: v, label: COPY[v], icon: ICONS[v] }));
  return <ViewToggle value={value} onChange={onChange} options={options} ariaLabel={COPY.label} />;
}
