/**
 * Numbered pages of a list ("1–20 dari 45 tugas" plus page buttons), shared by the Tugas table and,
 * per column, the Kanban board. Renders nothing while every row fits on one page, so a short list
 * keeps a clean bottom edge.
 */
import { Box, Group, Pagination, Text, useMatches } from '@mantine/core';
import { useT } from '~/i18n';
import { NAMESPACES } from '~/i18n/registry';

/** Indonesian source text for callers and tests; the component shows the active language. */
export const PAGINATION_COPY = NAMESPACES.common.id.pagination;

/**
 * Page buttons on each side of the current one. On a phone none, so first · current · last plus the
 * arrows (at most 7 controls) fit 375 px; from `sm` one, at most 9 controls.
 */
const SIBLINGS = { base: 0, sm: 1 } as const;

/** The last page that holds a row of `total`; at least 1. */
export const lastPageOf = (total: number, pageSize: number) =>
  Math.max(1, Math.ceil(total / pageSize));

type Props = {
  /** 1-based current page. */
  page: number;
  pageSize: number;
  /** Rows matching across all pages. */
  total: number;
  /** Rows on this page (the last page may hold fewer than `pageSize`). */
  shown: number;
  /** What the rows are, in the range text: "tugas". */
  noun: string;
  onChange: (page: number) => void;
  /** Names the navigation for screen readers when a screen has several (Kanban columns). */
  label?: string;
};

export function ListPagination({ page, pageSize, total, shown, noun, onChange, label }: Props) {
  const t = useT('common').pagination;
  const siblings = useMatches(SIBLINGS);
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(first + Math.max(shown, 1) - 1, total);
  return (
    <Box component="nav" aria-label={label ?? t.label}>
      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
        <Text size="sm" c="dimmed" aria-live="polite">
          {t.range(first, last, total, noun)}
        </Text>
        <Pagination
          value={page}
          total={lastPageOf(total, pageSize)}
          onChange={onChange}
          siblings={siblings}
          getItemProps={(n) => ({ 'aria-label': t.page(n) })}
          getControlProps={(control) => ({ 'aria-label': t[control] })}
        />
      </Group>
    </Box>
  );
}
