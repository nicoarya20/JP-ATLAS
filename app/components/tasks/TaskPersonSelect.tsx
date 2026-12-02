/**
 * The Orang filter of the Tugas page (T-06): the loader's first people, then a server search as
 * the user types. The chosen person keeps their name even when the search no longer lists them.
 */
import { Select } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { useState } from 'react';
import { type PersonOption, personOptions, useTaskPeople } from '~/lib/tasks-people';
import { useTaskCopy } from './task-copy';

/** Wait this long after the last keystroke before asking the server (one request per pause). */
const SEARCH_DEBOUNCE_MS = 300;

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Fixed options first ("Siapa saja", "Saya"); never replaced by a search. */
  fixed: readonly PersonOption[];
  /** The loader's people, including the one in `?orang=` when the viewer may see them. */
  initial: readonly PersonOption[];
};

export function TaskPersonSelect({ value, onChange, fixed, initial }: Props) {
  const { FILTER_COPY } = useTaskCopy();

  const known = [...fixed, ...initial];
  const [chosen, setChosen] = useState<PersonOption | null>(
    () => known.find((o) => o.value === value) ?? null,
  );
  // Mantine shows the search text in the input, so it starts as the chosen label (SSR matches).
  const [search, setSearch] = useState(chosen?.label ?? '');
  const [typed] = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  // The input shows the chosen label once picked; that is not a search.
  const asking = typed !== '' && typed !== chosen?.label;
  const found = useTaskPeople(asking ? typed : '');
  const people = personOptions(
    initial,
    asking ? (found.data ?? null) : null,
    chosen && !fixed.some((o) => o.value === chosen.value) ? chosen : null,
  );
  const data = [...fixed, ...people];
  return (
    <Select
      label={FILTER_COPY.personLabel}
      data={data}
      value={value}
      searchable
      searchValue={search}
      onSearchChange={setSearch}
      allowDeselect={false}
      nothingFoundMessage={
        found.isFetching ? FILTER_COPY.personSearching : FILTER_COPY.personNotFound
      }
      onChange={(v, option) => {
        setChosen(option ?? null);
        onChange(v ?? '');
      }}
      flex="1 1 12rem"
    />
  );
}
