/**
 * "Tabel / Kanban / Gantt" switch of the task list (Tampilan Tugas); the value lives in the URL
 * (`?tampilan=`, default Tabel left out). Every option shows an icon and a word, never an icon alone.
 */
import type { IconType } from 'react-icons';
import { FiBarChart2, FiColumns, FiList } from 'react-icons/fi';
import { type ViewOption, ViewToggle } from '~/components/ui/ViewToggle';
import { TASK_VIEWS, type TaskView } from '~/lib/tasks-view';

export const TASK_VIEW_COPY = {
  label: 'Pilih tampilan tugas',
  tabel: 'Tabel',
  kanban: 'Kanban',
  gantt: 'Gantt',
} as const satisfies Record<TaskView | 'label', string>;

const ICONS: Record<TaskView, IconType> = { tabel: FiList, kanban: FiColumns, gantt: FiBarChart2 };

const OPTIONS: ViewOption<TaskView>[] = TASK_VIEWS.map((v) => ({
  value: v,
  label: TASK_VIEW_COPY[v],
  icon: ICONS[v],
}));

type Props = { value: TaskView; onChange: (view: TaskView) => void };

export function TaskViewSwitch({ value, onChange }: Props) {
  return (
    <ViewToggle
      value={value}
      onChange={onChange}
      options={OPTIONS}
      ariaLabel={TASK_VIEW_COPY.label}
    />
  );
}
