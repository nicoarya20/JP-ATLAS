/**
 * Empty task list (K8): first use says where tasks will come from; a filter that matches nothing
 * says so and offers "Hapus saringan" instead (P3 §2 Tugas ①②④, Proyek ⑨).
 */
import { FiCheckSquare, FiFilter } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { type TaskCopy, useTaskCopy } from './task-copy';

/** Which list is empty: my tasks, every task I may see, or one project's tab. */
export type TaskEmptyVariant = 'mine' | 'all' | 'project';

const firstUse = (copy: TaskCopy['EMPTY_COPY']) =>
  ({
    mine: { title: copy.mineTitle, description: copy.mineHint },
    all: { title: copy.allTitle, description: copy.allHint },
    project: { title: copy.projectTitle, description: copy.projectHint },
  }) as const;

type Props = {
  variant: TaskEmptyVariant;
  /** The list is empty because of the filters, not because there are no tasks. */
  filtered: boolean;
  onResetFilters: () => void;
  /** Link to the task form, only when the server says the viewer may create one (`caps.createTask`). */
  createTo?: string | null;
};

export function TaskEmpty({ variant, filtered, onResetFilters, createTo }: Props) {
  const { EMPTY_COPY } = useTaskCopy();

  if (filtered) {
    return (
      <EmptyState
        icon={FiFilter}
        title={EMPTY_COPY.filteredTitle}
        description={EMPTY_COPY.filteredHint}
        action={{ label: EMPTY_COPY.resetFilters, onClick: onResetFilters }}
      />
    );
  }
  return (
    <EmptyState
      icon={FiCheckSquare}
      {...firstUse(EMPTY_COPY)[variant]}
      action={createTo ? { label: EMPTY_COPY.create, to: createTo } : undefined}
    />
  );
}
