/** Search, scope, view switch, status chips, "Perlu perhatian" and sort of the project list (wireframe rows 2-3); state lives in the URL. */
import {
  Chip,
  Divider,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import { useEffect, useState } from 'react';
import { FiSearch } from 'react-icons/fi';
import { useT } from '~/i18n';
import { usePmLabels } from '~/lib/pm-labels';
import {
  attentionPatch,
  DEFAULT_PROJECT_FILTERS,
  type ProjectFilters as Filters,
  PROJECT_FILTER_PARAMS,
  PROJECT_SEARCH_MAX,
  type ScopeSlug,
  type SortSlug,
  type StatusSlug,
  statusPatch,
} from '~/lib/projects-filters';
import type { FilterPatch } from '~/lib/use-url-filters';
import { AttentionChip } from './AttentionChip';
import { ViewToggle } from './ViewToggle';

/** Typing pauses this long before the URL (and the query) changes. */
const SEARCH_DEBOUNCE_MS = 350;
const ALL = '';
/** Selected by no chip: while "Perlu perhatian" is on, no status chip looks active. */
const NO_STATUS_CHIP = '-';

type Props = {
  filters: Filters;
  /** From the server's list policy; a Member never sees the toggle (and is clamped anyway, M11). */
  canSeeAll: boolean;
  onChange: (patch: FilterPatch) => void;
};
const SORT_LABEL_ID = 'project-sort-label';

export function ProjectFilters({ filters, canSeeAll, onChange }: Props) {
  const { list: LIST_COPY } = useT('projects');
  const { projectStatus: PROJECT_STATUS_LABELS } = usePmLabels();
  /** The chips of the wireframe, in its order; canceled projects are reachable by search only. */
  const STATUS_CHIPS: { value: StatusSlug | typeof ALL; label: string }[] = [
    { value: ALL, label: LIST_COPY.statusAll },
    { value: 'berjalan', label: PROJECT_STATUS_LABELS.active.label },
    { value: 'ditunda', label: PROJECT_STATUS_LABELS.on_hold.label },
    { value: 'selesai', label: PROJECT_STATUS_LABELS.completed.label },
    { value: 'draf', label: PROJECT_STATUS_LABELS.draft.label },
  ];

  const SORTS: { value: SortSlug; label: string }[] = [
    { value: 'tenggat', label: LIST_COPY.sortDue },
    { value: 'terbaru', label: LIST_COPY.sortRecent },
    { value: 'nama', label: LIST_COPY.sortName },
  ];

  const SCOPES: { value: ScopeSlug; label: string }[] = [
    { value: 'saya', label: LIST_COPY.scopeMine },
    { value: 'semua', label: LIST_COPY.scopeAll },
  ];
  const P = PROJECT_FILTER_PARAMS;
  const [search, setSearch] = useState(filters.q);
  const commitSearch = useDebouncedCallback(
    (q: string) => onChange({ [P.q]: q }),
    SEARCH_DEBOUNCE_MS,
  );
  // "Hapus saringan" navigates without remounting; keep the box unless it already shows that query.
  useEffect(() => {
    setSearch((current) => (current.trim() === filters.q ? current : filters.q));
  }, [filters.q]);
  // Defaults leave the URL, so a clean list keeps a clean address.
  const orDefault = (v: string, d: string) => (v === d ? null : v);
  return (
    <Stack gap="sm">
      <Group gap="sm" wrap="wrap" align="center">
        <TextInput
          aria-label={LIST_COPY.searchLabel}
          placeholder={LIST_COPY.searchPlaceholder}
          leftSection={<FiSearch size="1.25em" aria-hidden />}
          value={search}
          maxLength={PROJECT_SEARCH_MAX}
          onChange={(e) => {
            setSearch(e.currentTarget.value);
            commitSearch(e.currentTarget.value);
          }}
          flex="1 1 16rem"
        />
        {canSeeAll && (
          <SegmentedControl
            aria-label={LIST_COPY.scopeLabel}
            data={SCOPES}
            value={filters.lingkup}
            onChange={(v) => onChange({ [P.scope]: orDefault(v, DEFAULT_PROJECT_FILTERS.lingkup) })}
          />
        )}
        <Group ml="auto" flex="none">
          <ViewToggle
            value={filters.tampilan}
            onChange={(v) => onChange({ [P.view]: orDefault(v, DEFAULT_PROJECT_FILTERS.tampilan) })}
          />
        </Group>
      </Group>
      <Group gap="md" wrap="wrap" align="center">
        <Chip.Group
          multiple={false}
          value={filters.perhatian ? NO_STATUS_CHIP : (filters.status ?? ALL)}
          onChange={(v) => onChange(statusPatch(v))}
        >
          <Group gap="xs" wrap="wrap" role="group" aria-label={LIST_COPY.statusLabel}>
            {STATUS_CHIPS.map((c) => (
              <Chip key={c.value || 'semua'} value={c.value}>
                {c.label}
              </Chip>
            ))}
          </Group>
        </Chip.Group>
        <Divider orientation="vertical" visibleFrom="sm" />
        <AttentionChip active={filters.perhatian} onChange={(on) => onChange(attentionPatch(on))} />
        <Group gap="xs" wrap="wrap" ml="auto">
          <Text id={SORT_LABEL_ID} size="sm" c="dimmed">
            {LIST_COPY.sortPrefix}
          </Text>
          <Select
            aria-labelledby={SORT_LABEL_ID}
            data={SORTS}
            value={filters.urut}
            allowDeselect={false}
            onChange={(v) =>
              v && onChange({ [P.sort]: orDefault(v, DEFAULT_PROJECT_FILTERS.urut) })
            }
            flex="0 1 13rem"
          />
        </Group>
      </Group>
    </Stack>
  );
}
