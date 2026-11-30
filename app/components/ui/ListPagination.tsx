/**
 * Numbered pages of a list ("1–20 dari 45 tugas" plus page buttons), shared by the Tugas table and,
 * per column, the Kanban board. Renders nothing while every row fits on one page, so a short list
 * keeps a clean bottom edge.
 */
import { Box, Group, Pagination, Text, useMatches } from '@mantine/core';

export const PAGINATION_COPY = {
  label: 'Halaman daftar',
  range: (first: number, last: number, total: number, noun: string) =>
    `${first}–${last} dari ${total} ${noun}`,
  page: (n: number) => `Halaman ${n}`,
  first: 'Halaman pertama',
  previous: 'Halaman sebelumnya',
  next: 'Halaman berikutnya',
  last: 'Halaman terakhir',
} as const;

const CONTROL_LABELS = {
  first: PAGINATION_COPY.first,
  previous: PAGINATION_COPY.previous,
  next: PAGINATION_COPY.next,
  last: PAGINATION_COPY.last,
} as const;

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

export function ListPagination({
  page,
  pageSize,
  total,
  shown,
  noun,
  onChange,
  label = PAGINATION_COPY.label,
}: Props) {
  const siblings = useMatches(SIBLINGS);
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(first + Math.max(shown, 1) - 1, total);
  return (
    <Box component="nav" aria-label={label}>
      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
        <Text size="sm" c="dimmed" aria-live="polite">
          {PAGINATION_COPY.range(first, last, total, noun)}
        </Text>
        <Pagination
          value={page}
          total={lastPageOf(total, pageSize)}
          onChange={onChange}
          siblings={siblings}
          getItemProps={(n) => ({ 'aria-label': PAGINATION_COPY.page(n) })}
          getControlProps={(control) => ({ 'aria-label': CONTROL_LABELS[control] })}
        />
      </Group>
    </Box>
  );
}
