/**
 * Desktop-only bar above every signed-in page: search on the left; bell, theme and account on the
 * right. It sticks to the top while the page scrolls. Phones keep the AppShell mobile header instead.
 */
import { Box, Divider, Group, Paper } from '@mantine/core';
import type { ReactNode } from 'react';
import { PAGE_WIDTHS } from '~/components/ui/PageContainer';
import { ThemeToggle } from '../ThemeToggle';

/** Height of the stuck bar incl. its top gap (px); in-page anchors use it to land below the bar. */
export const TOPBAR_OFFSET = 96;

/** Search box width cap (px): wide enough for "Cari “…” di Proyek", never the whole bar. */
const SEARCH_MAX_WIDTH = 520;

type Props = {
  /** Global search; areas without one (admin consoles) leave the left side empty. */
  search?: ReactNode;
  bell?: ReactNode;
  account: ReactNode;
};

export function DesktopTopbar({ search, bell, account }: Props) {
  return (
    // The canvas-coloured strip behind the card hides content scrolling underneath. It replaces the
    // main area's top padding (negative margin) so the bar sits exactly where the page used to start.
    <Box
      visibleFrom="sm"
      pos="sticky"
      top={0}
      mt="calc(-1 * var(--mantine-spacing-md))"
      pt="md"
      pb="xs"
      px={{ base: 'sm', md: 'md' }}
      maw={PAGE_WIDTHS.wide}
      bg="var(--jp-canvas)"
      style={{ zIndex: 'var(--mantine-z-index-app)' }}
    >
      <Paper component="header" px="md" py="xs" aria-label="Bilah atas">
        <Group justify="space-between" wrap="nowrap" gap="md">
          <Box flex={1} maw={SEARCH_MAX_WIDTH} miw={0}>
            {search}
          </Box>
          <Group gap="xs" wrap="nowrap" flex="none">
            {bell}
            <ThemeToggle collapsed />
            <Divider orientation="vertical" />
            {account}
          </Group>
        </Group>
      </Paper>
    </Box>
  );
}
