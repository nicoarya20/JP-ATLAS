import { Box, Group, SegmentedControl, Text, Tooltip } from '@mantine/core';
import { useState } from 'react';
import { FiBarChart2 } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { SectionCard } from '~/components/ui/SectionCard';
import type { DailyPoint } from '~/lib/ai-usage-api';
import { barFractions, formatTokens, formatUsd, shortDate } from '~/lib/ai-usage-format';

type Metric = 'calls' | 'tokens' | 'costUsd';
const OPTIONS = [
  { value: 'calls', label: 'Panggilan' },
  { value: 'tokens', label: 'Token' },
  { value: 'costUsd', label: 'Biaya' },
];
const CHART_HEIGHT = 140;
const MIN_BAR_PX = 2;

const fmt = (m: Metric, v: number) =>
  m === 'tokens' ? formatTokens(v) : m === 'costUsd' ? formatUsd(v) : v.toLocaleString('id-ID');

/** Bar chart of the last 14 days built from plain boxes (no chart dependency). */
export function UsageChart({ daily }: { daily: DailyPoint[] }) {
  const [metric, setMetric] = useState<Metric>('calls');
  const fractions = barFractions(daily, (p) => p[metric]);
  const empty = daily.every((p) => p[metric] === 0);
  return (
    <SectionCard
      title="14 hari terakhir"
      subtitle="Pemakaian AI per hari; batang merah = hari dengan galat"
    >
      <SegmentedControl
        size="xs"
        data={OPTIONS}
        value={metric}
        onChange={(v) => setMetric(v as Metric)}
        aria-label="Ukuran grafik"
      />
      {empty ? (
        <EmptyState
          icon={FiBarChart2}
          title="Belum ada pemakaian"
          description="Grafik terisi setelah ada panggilan AI."
        />
      ) : (
        <Group
          gap={4}
          align="flex-end"
          wrap="nowrap"
          h={CHART_HEIGHT}
          role="img"
          aria-label="Grafik pemakaian 14 hari"
        >
          {daily.map((p, i) => (
            <Tooltip
              key={p.date}
              label={`${p.date}: ${fmt(metric, p[metric])}${p.errors ? ` · ${p.errors} galat` : ''}`}
              events={{ hover: true, focus: true, touch: true }}
            >
              <Box
                flex={1}
                miw={0}
                tabIndex={0}
                bg={p.errors > 0 ? 'danger.6' : 'atlas.6'}
                style={{
                  height: `${fractions[i] * 100}%`,
                  minHeight: MIN_BAR_PX,
                  borderRadius: 'var(--mantine-radius-xs)',
                }}
              />
            </Tooltip>
          ))}
        </Group>
      )}
      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {daily[0] ? shortDate(daily[0].date) : ''}
        </Text>
        <Text size="xs" c="dimmed">
          {daily.at(-1) ? shortDate(daily.at(-1)?.date ?? '') : ''}
        </Text>
      </Group>
    </SectionCard>
  );
}
