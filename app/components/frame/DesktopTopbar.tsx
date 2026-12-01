/**
 * Desktop-only header strip above every signed-in page (Teamify style): a full-width white bar with a
 * borderless search on the left; quick actions, bell, theme and account on the right. It sticks to the
 * top while the page scrolls. Phones keep the AppShell mobile header instead.
 */
import { Box, Divider, Group } from '@mantine/core';
import type { ReactNode } from 'react';
import { useT } from '~/i18n';
import { ThemeToggle } from '../ThemeToggle';

/** Height of the stuck bar (px); in-page anchors use it to land below the bar. */
export const TOPBAR_OFFSET = 72;

/** Search box width cap (px): wide enough for "Cari “…” di Proyek", never the whole bar. */
const SEARCH_MAX_WIDTH = 520;
/** Pulls the strip over AppShell.Main's padding so it runs edge to edge beside the sidebar. */
const BLEED = 'calc(-1 * var(--app-shell-padding))';

type Props = {
  /** Global search; areas without one (admin consoles) leave the left side empty. */
  search?: ReactNode;
  /** Primary action(s), e.g. the "+ Tambah" menu; shown before the bell. */
  actions?: ReactNode;
  bell?: ReactNode;
  account: ReactNode;
};

export function DesktopTopbar({ search, actions, bell, account }: Props) {
  const topbarLabel = useT('shell').frame.topbar;
  return (
    <Box
      component="header"
      aria-label={topbarLabel}
      visibleFrom="sm"
      pos="sticky"
      top={0}
      mt={BLEED}
      mx={BLEED}
      mb="xs"
      px="xl"
      py="sm"
      bg="var(--mantine-color-body)"
      style={{ zIndex: 'var(--mantine-z-index-app)', borderBottom: '1px solid var(--jp-line)' }}
    >
      <Group justify="space-between" wrap="nowrap" gap="md">
        <Box flex={1} maw={SEARCH_MAX_WIDTH} miw={0}>
          {search}
        </Box>
        <Group gap="sm" wrap="nowrap" flex="0 0 auto">
          {actions}
          {bell}
          <ThemeToggle collapsed />
          <Divider orientation="vertical" />
          {account}
        </Group>
      </Group>
    </Box>
  );
}
