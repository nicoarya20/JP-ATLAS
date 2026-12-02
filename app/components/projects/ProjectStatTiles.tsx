/**
 * Four headline tiles above the project list (desktop). Each tile is also the shortcut to its filter
 * and shows when that filter is on; the colour is never the only signal (icon + label + pressed ring).
 */
import { Box, Group, SimpleGrid, Text, ThemeIcon, UnstyledButton } from '@mantine/core';
import type { IconType } from 'react-icons';
import { FiAlertTriangle, FiCheckCircle, FiFolder, FiPlayCircle } from 'react-icons/fi';
import { localeTag, type NamespaceMessages, useLocale, useT } from '~/i18n';
import { usePmLabels } from '~/lib/pm-labels';
import type { ProjectStats } from '~/lib/projects-api';
import {
  attentionPatch,
  type ProjectFilters as Filters,
  statusPatch,
} from '~/lib/projects-filters';
import type { FilterPatch } from '~/lib/use-url-filters';
import './stat-tiles.css';

type StatTilesCopy = NamespaceMessages<'projects'>['statTiles'];

type Tile = {
  key: keyof ProjectStats;
  label: string;
  /** Role colour from the theme palette (tint background + icon), never a raw hex. */
  color: string;
  Icon: IconType;
  patch: FilterPatch;
  isOn: (f: Filters) => boolean;
};

/** The four tiles in the language of `copy`/`statusLabels`; keys, filters and icons never change. */
export function statTiles(
  copy: StatTilesCopy,
  statusLabels: Record<'active' | 'completed', string>,
): readonly Tile[] {
  return [
    {
      key: 'total',
      label: copy.total,
      color: 'gray',
      Icon: FiFolder,
      patch: statusPatch(''),
      isOn: (f) => f.status === null && !f.perhatian,
    },
    {
      key: 'active',
      label: statusLabels.active,
      color: 'atlas',
      Icon: FiPlayCircle,
      patch: statusPatch('berjalan'),
      isOn: (f) => f.status === 'berjalan' && !f.perhatian,
    },
    {
      key: 'completed',
      label: statusLabels.completed,
      color: 'ok',
      Icon: FiCheckCircle,
      patch: statusPatch('selesai'),
      isOn: (f) => f.status === 'selesai',
    },
    {
      key: 'attention',
      label: copy.attention,
      color: 'danger',
      Icon: FiAlertTriangle,
      patch: attentionPatch(true),
      isOn: (f) => f.perhatian,
    },
  ];
}

type Props = {
  /** `undefined` while the counts cannot be shown (failed load): tiles read "—" but still filter. */
  stats: ProjectStats | undefined;
  filters: Filters;
  onChange: (patch: FilterPatch) => void;
};

export function ProjectStatTiles({ stats, filters, onChange }: Props) {
  const { statTiles: STAT_TILES_COPY } = useT('projects');
  const locale = useLocale();
  const { projectStatus } = usePmLabels();
  const nf = new Intl.NumberFormat(localeTag(locale));
  const STAT_TILES = statTiles(STAT_TILES_COPY, {
    active: projectStatus.active.label,
    completed: projectStatus.completed.label,
  });
  return (
    <SimpleGrid
      visibleFrom="sm"
      cols={{ base: 2, lg: 4 }}
      spacing="md"
      role="group"
      aria-label={STAT_TILES_COPY.label}
    >
      {STAT_TILES.map((t) => {
        const on = t.isOn(filters);
        const value = stats ? nf.format(stats[t.key]) : STAT_TILES_COPY.unknown;
        return (
          <UnstyledButton
            key={t.key}
            className="mk-stat-tile"
            aria-pressed={on}
            title={stats ? undefined : STAT_TILES_COPY.unknownHint}
            onClick={() => onChange(t.patch)}
            p="md"
            bdrs="md"
            bg="var(--mantine-color-body)"
            bd={`1px solid ${on ? 'var(--mantine-color-atlas-filled)' : 'var(--jp-line)'}`}
          >
            {/* Teamify statistic: tinted icon square on the left, the number and its label beside it.
                nowrap is safe: the icon keeps its size and the text box shrinks (miw 0). */}
            <Group gap="md" wrap="nowrap" align="center">
              <ThemeIcon variant="light" color={t.color} size={48} radius="md" aria-hidden>
                <t.Icon size="1.5em" />
              </ThemeIcon>
              <Box miw={0}>
                <Text fz={28} fw={800} lh={1.1}>
                  {value}
                </Text>
                <Text size="sm" c="dimmed" fw={500}>
                  {t.label}
                </Text>
              </Box>
            </Group>
          </UnstyledButton>
        );
      })}
    </SimpleGrid>
  );
}
