/** View (Daftar/Kalender), tab, search, kind and project of the Events page; the state lives in the URL. */
import { Group, SegmentedControl, Select, TextInput } from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import { EVENT_SEARCH_MAX } from '@server/event/events.dto';
import { EVENT_KINDS, type EventKind } from '@server/pm/enums';
import { useEffect, useState } from 'react';
import { FiCalendar, FiList, FiSearch } from 'react-icons/fi';
import { type ViewOption, ViewToggle } from '~/components/ui/ViewToggle';
import {
  EVENT_FILTER_PARAMS,
  type EventTimeSlug,
  type EventView,
  type EventFilters as Filters,
  timePatch,
  viewPatch,
} from '~/lib/events-filters';
import { EVENT_KIND_LABELS } from '~/lib/events-format';
import type { FilterPatch } from '~/lib/use-url-filters';
import { EVENTS_COPY } from './events.copy';
import { CALENDAR_COPY } from './events-calendar.copy';

/** Typing pauses this long before the URL (and the query) changes. */
const SEARCH_DEBOUNCE_MS = 350;

export type EventOption = { value: string; label: string };

const KIND_OPTIONS = EVENT_KINDS.map((k) => ({ value: k, label: EVENT_KIND_LABELS[k] }));
const TAB_OPTIONS: { value: EventTimeSlug; label: string }[] = [
  { value: 'akan-datang', label: EVENTS_COPY.upcoming },
  { value: 'lewat', label: EVENTS_COPY.past },
];

const VIEW_OPTIONS: ViewOption<EventView>[] = [
  { value: 'daftar', label: CALENDAR_COPY.list, icon: FiList },
  { value: 'kalender', label: CALENDAR_COPY.calendar, icon: FiCalendar },
];

type Props = {
  filters: Filters;
  projects: EventOption[];
  onChange: (patch: FilterPatch) => void;
};

export function EventFilters({ filters, projects, onChange }: Props) {
  const P = EVENT_FILTER_PARAMS;
  const [search, setSearch] = useState(filters.q);
  const commitSearch = useDebouncedCallback(
    (q: string) => onChange({ [P.q]: q }),
    SEARCH_DEBOUNCE_MS,
  );
  // "Hapus saringan" navigates without remounting; keep the box unless it already shows that query.
  useEffect(() => {
    setSearch((current) => (current.trim() === filters.q ? current : filters.q));
  }, [filters.q]);
  return (
    <Group gap="sm" wrap="wrap" align="center">
      <ViewToggle
        ariaLabel={CALENDAR_COPY.viewLabel}
        value={filters.tampilan}
        onChange={(v) => onChange(viewPatch(v))}
        options={VIEW_OPTIONS}
      />
      {/* The calendar shows past and coming days alike, so the time tab belongs to the list only. */}
      {filters.tampilan === 'daftar' && (
        <SegmentedControl
          aria-label={EVENTS_COPY.tabLabel}
          value={filters.waktu}
          onChange={(v) => onChange(timePatch(v as EventTimeSlug))}
          data={TAB_OPTIONS}
        />
      )}
      <TextInput
        aria-label={EVENTS_COPY.searchLabel}
        placeholder={EVENTS_COPY.searchPlaceholder}
        leftSection={<FiSearch size="1.25em" aria-hidden />}
        value={search}
        maxLength={EVENT_SEARCH_MAX}
        onChange={(e) => {
          setSearch(e.currentTarget.value);
          commitSearch(e.currentTarget.value);
        }}
        flex="2 1 14rem"
      />
      <Select
        aria-label={EVENTS_COPY.kindLabel}
        placeholder={EVENTS_COPY.allKinds}
        data={KIND_OPTIONS}
        value={filters.jenis || null}
        onChange={(v) => onChange({ [P.kind]: (v as EventKind | null) ?? null })}
        clearable
        flex="1 1 10rem"
      />
      {projects.length > 0 && (
        <Select
          aria-label={EVENTS_COPY.projectLabel}
          placeholder={EVENTS_COPY.allProjects}
          data={projects}
          value={filters.proyek || null}
          onChange={(v) => onChange({ [P.project]: v })}
          clearable
          searchable
          flex="1 1 12rem"
        />
      )}
    </Group>
  );
}
