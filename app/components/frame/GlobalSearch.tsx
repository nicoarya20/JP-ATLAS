/** Desktop top-bar search: jump to a page, or carry the term into the project or task list's own search. */
import { Autocomplete, Kbd, type OptionsFilter } from '@mantine/core';
import { useHotkeys } from '@mantine/hooks';
import { useMemo, useRef, useState } from 'react';
import { FiSearch } from 'react-icons/fi';
import { useNavigate } from 'react-router';
import {
  GLOBAL_SEARCH_COPY,
  GLOBAL_SEARCH_MAX,
  type SearchScope,
  searchTargets,
  targetFor,
} from './global-search';
import type { NavGroup } from './nav';

type Props = { nav: NavGroup[]; scopes: SearchScope[] };

/** Every option is already a match, so Mantine's own label filter would only hide valid ones. */
const KEEP_ALL: OptionsFilter = ({ options }) => options;

export function GlobalSearch({ nav, scopes }: Props) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  // Mantine writes the picked option's label back into the box right after onOptionSubmit; this
  // flag turns that one write into a clear, so the bar is empty again on the page it led to.
  const picked = useRef(false);
  const groups = useMemo(() => searchTargets(value, nav, scopes), [value, nav, scopes]);
  // "/" is ignored while typing in another field (Mantine skips inputs), so it never eats a slash.
  useHotkeys([['/', () => input.current?.focus()]]);

  return (
    <Autocomplete
      ref={input}
      aria-label={GLOBAL_SEARCH_COPY.label}
      placeholder={GLOBAL_SEARCH_COPY.placeholder}
      leftSection={<FiSearch size="1.25em" aria-hidden />}
      rightSection={value ? null : <Kbd title={GLOBAL_SEARCH_COPY.shortcutHint}>/</Kbd>}
      rightSectionPointerEvents="none"
      value={value}
      onChange={(next) => {
        setValue(picked.current ? '' : next);
        picked.current = false;
      }}
      data={groups}
      filter={KEEP_ALL}
      maxLength={GLOBAL_SEARCH_MAX}
      selectFirstOptionOnChange
      onOptionSubmit={(choice) => {
        const to = targetFor(choice, groups);
        picked.current = true;
        input.current?.blur();
        if (to) navigate(to);
      }}
      // Teamify: no box, just the icon and the prompt; the focus ring still marks the field.
      variant="unstyled"
      w="100%"
    />
  );
}
