import { Badge, Group, Stack, Text } from '@mantine/core';
import { FiLayers } from 'react-icons/fi';
import { TruncatedText } from '~/components/logs/TruncatedText';
import { EmptyState } from '~/components/ui/EmptyState';
import { ResponsiveTable } from '~/components/ui/ResponsiveTable';
import { SectionCard } from '~/components/ui/SectionCard';
import type { FeatureUsage, ModelUsage } from '~/lib/ai-usage-api';
import { formatAudioMinutes, formatTokens, formatUsd } from '~/lib/ai-usage-format';

const NO_PRICE = 'tarif belum diisi';
const n = (v: number) => v.toLocaleString('id-ID');
const minutes = (seconds: number) => (seconds > 0 ? formatAudioMinutes(seconds) : '—');

function Cost({ value }: { value: number | null }) {
  if (value !== null) return <>{formatUsd(value)}</>;
  return (
    <Text span size="xs" c="dimmed">
      {NO_PRICE}
    </Text>
  );
}

const featureEmpty = (
  <EmptyState
    icon={FiLayers}
    title="Belum ada pemakaian per fitur"
    description="Tabel terisi setelah ada panggilan AI."
  />
);

/** Per-feature usage: table from `sm` up, cards on mobile. */
export function FeatureTable({ rows }: { rows: FeatureUsage[] }) {
  return (
    <SectionCard title="Per fitur" subtitle="Panggilan, token, menit audio, dan biaya bulan ini">
      <ResponsiveTable
        label="Pemakaian AI per fitur"
        rows={rows}
        getRowKey={(r) => r.feature}
        empty={featureEmpty}
        columns={[
          { key: 'feature', header: 'Fitur', cell: (r) => r.feature },
          { key: 'calls', header: 'Panggilan', align: 'right', cell: (r) => n(r.calls) },
          {
            key: 'tokens',
            header: 'Token',
            align: 'right',
            hideBelow: 'md',
            cell: (r) => formatTokens(r.tokens),
          },
          {
            key: 'audio',
            header: 'Menit audio',
            align: 'right',
            hideBelow: 'md',
            cell: (r) => minutes(r.audioSeconds),
          },
          { key: 'cost', header: 'Biaya', align: 'right', cell: (r) => <Cost value={r.costUsd} /> },
          { key: 'errors', header: 'Galat', align: 'right', cell: (r) => n(r.errors) },
        ]}
        renderCard={(r) => (
          <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
            <Stack gap={4} miw={0} flex={1}>
              <TruncatedText fw={600}>{r.feature}</TruncatedText>
              <Text size="xs" c="dimmed">
                {n(r.calls)} panggilan · {formatTokens(r.tokens)} token
                {r.audioSeconds > 0 && ` · ${formatAudioMinutes(r.audioSeconds)} menit audio`}
              </Text>
              <Text size="xs">
                Biaya: <Cost value={r.costUsd} />
              </Text>
            </Stack>
            {r.errors > 0 && <Badge color="danger">{n(r.errors)} galat</Badge>}
          </Group>
        )}
      />
    </SectionCard>
  );
}

/** Per-model usage with a "tarif belum diisi" badge for unpriced models. */
export function ModelTable({ rows }: { rows: ModelUsage[] }) {
  return (
    <SectionCard title="Per model" subtitle="Token masuk dan keluar per model">
      <ResponsiveTable
        label="Pemakaian AI per model"
        rows={rows}
        getRowKey={(r) => `${r.adapter}:${r.model}`}
        empty={featureEmpty}
        columns={[
          { key: 'model', header: 'Model', cell: (r) => <TruncatedText>{r.model}</TruncatedText> },
          { key: 'adapter', header: 'Adapter', hideBelow: 'md', cell: (r) => r.adapter },
          { key: 'calls', header: 'Panggilan', align: 'right', cell: (r) => n(r.calls) },
          {
            key: 'in',
            header: 'Masuk',
            align: 'right',
            hideBelow: 'md',
            cell: (r) => formatTokens(r.inputTokens),
          },
          {
            key: 'out',
            header: 'Keluar',
            align: 'right',
            hideBelow: 'md',
            cell: (r) => formatTokens(r.outputTokens),
          },
          {
            key: 'audio',
            header: 'Menit audio',
            align: 'right',
            hideBelow: 'md',
            cell: (r) => minutes(r.audioSeconds),
          },
          { key: 'cost', header: 'Biaya', align: 'right', cell: (r) => <Cost value={r.costUsd} /> },
        ]}
        renderCard={(r) => (
          <Stack gap={4}>
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <TruncatedText fw={600} miw={0}>
                {r.model}
              </TruncatedText>
              {!r.priced && <Badge color="warn">{NO_PRICE}</Badge>}
            </Group>
            <Text size="xs" c="dimmed">
              {r.adapter} · {n(r.calls)} panggilan
            </Text>
            <Text size="xs" c="dimmed">
              {formatTokens(r.inputTokens)} masuk · {formatTokens(r.outputTokens)} keluar
            </Text>
            {r.audioSeconds > 0 && (
              <Text size="xs" c="dimmed">
                {formatAudioMinutes(r.audioSeconds)} menit audio
              </Text>
            )}
            <Text size="xs">
              Biaya: <Cost value={r.costUsd} />
            </Text>
          </Stack>
        )}
      />
    </SectionCard>
  );
}
