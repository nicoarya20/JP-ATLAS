/** The Tenggat · Proyek · Orang · Prioritas row of the task list filters (P3 §2 Tugas ①②, Proyek ⑨). */
import { Group, MultiSelect, Select } from '@mantine/core';
import { usePmLabels } from '~/lib/pm-labels';
import { DUE_SLUGS, dueApplies, type TaskDueSlug } from '~/lib/tasks-filter-slugs';
import {
  type TaskFilters as Filters,
  PERSON_ME,
  PRIORITY_SLUGS,
  type PrioritySlug,
  personApplies,
  TASK_FILTER_PARAMS,
} from '~/lib/tasks-filters';
import type { FilterPatch } from '~/lib/use-url-filters';
import { TaskPersonSelect } from './TaskPersonSelect';
import { useTaskCopy } from './task-copy';

/** Select value of "any project" / "anyone" / "any due date"; an empty value leaves the URL. */
const ANY = '';

/** One option of the Proyek or Orang filter. */
export type FilterOption = { value: string; label: string };

type Props = {
  filters: Filters;
  onChange: (patch: FilterPatch) => void;
  /** Projects the viewer may see. */
  projects: FilterOption[];
  /**
   * People the viewer may pick; "Saya" is always offered first. On the Tugas page these are only the
   * first ones: typing searches the server (T-06). The project tab passes all its members.
   */
  people: FilterOption[];
  /** Project tab: the Proyek filter is left out because the list is pinned to one project. */
  locked?: boolean;
};

export function TaskFilterSelects({ filters, onChange, projects, people, locked }: Props) {
  const { FILTER_COPY, SCHEDULE_GROUP_LABELS } = useTaskCopy();
  const { priority: priorityLabels } = usePmLabels();
  const priorities = (Object.keys(PRIORITY_SLUGS) as PrioritySlug[]).map((slug) => ({
    value: slug,
    label: priorityLabels[PRIORITY_SLUGS[slug]].label,
  }));
  const dues = [
    { value: ANY, label: FILTER_COPY.dueAny },
    ...(Object.keys(DUE_SLUGS) as TaskDueSlug[]).map((slug) => ({
      value: slug,
      label: SCHEDULE_GROUP_LABELS[DUE_SLUGS[slug]],
    })),
  ];

  const P = TASK_FILTER_PARAMS;
  const personFixed = [
    { value: ANY, label: FILTER_COPY.personAny },
    { value: PERSON_ME, label: FILTER_COPY.personMe },
  ];
  const projectData = [{ value: ANY, label: FILTER_COPY.projectAny }, ...projects];
  return (
    <Group gap="sm" wrap="wrap" align="flex-end">
      {dueApplies(filters.status) && (
        <Select
          label={FILTER_COPY.dueLabel}
          data={dues}
          value={filters.tenggat ?? ANY}
          allowDeselect={false}
          onChange={(v) => onChange({ [P.due]: v || null })}
          flex="1 1 12rem"
        />
      )}
      {!locked && (
        <Select
          label={FILTER_COPY.projectLabel}
          data={projectData}
          value={filters.proyek ?? ANY}
          searchable
          allowDeselect={false}
          onChange={(v) => onChange({ [P.project]: v || null })}
          flex="1 1 12rem"
        />
      )}
      {personApplies(filters, Boolean(locked)) &&
        (locked ? (
          <Select
            label={FILTER_COPY.personLabel}
            data={[...personFixed, ...people]}
            value={filters.orang ?? ANY}
            searchable
            allowDeselect={false}
            onChange={(v) => onChange({ [P.person]: v || null })}
            flex="1 1 12rem"
          />
        ) : (
          <TaskPersonSelect
            value={filters.orang ?? ANY}
            fixed={personFixed}
            initial={people}
            onChange={(v) => onChange({ [P.person]: v || null })}
          />
        ))}
      <MultiSelect
        label={FILTER_COPY.priorityLabel}
        placeholder={filters.prioritas.length === 0 ? FILTER_COPY.priorityAny : undefined}
        data={priorities}
        value={filters.prioritas}
        clearable
        onChange={(v) => onChange({ [P.priority]: v })}
        flex="1 1 12rem"
      />
    </Group>
  );
}
