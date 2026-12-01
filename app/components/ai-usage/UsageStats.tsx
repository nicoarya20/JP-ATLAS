import { Alert, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { FiAlertCircle, FiAlertTriangle, FiCpu, FiDollarSign, FiMic, FiZap } from 'react-icons/fi';
import { StatTile } from '~/components/logs/StatTile';
import type { Totals, UsageReport } from '~/lib/ai-usage-api';
import { formatAudioMinutes, formatTokens, formatUsd } from '~/lib/ai-usage-format';

const UNPRICED_HINT = 'tarif belum diisi';

function tiles(period: string, t: Totals, unpriced: boolean) {
  const audio =
    t.audioSeconds > 0
      ? [
          {
            label: `Menit audio ${period}`,
            value: formatAudioMinutes(t.audioSeconds),
            hint: 'suara rapat ke teks',
            icon: FiMic,
          },
        ]
      : [];
  return [
    { label: `Panggilan ${period}`, value: t.calls.toLocaleString('id-ID'), icon: FiZap },
    {
      label: `Galat ${period}`,
      value: t.errors.toLocaleString('id-ID'),
      icon: FiAlertCircle,
      color: t.errors > 0 ? 'danger' : 'ok',
    },
    {
      label: `Token ${period}`,
      value: formatTokens(t.inputTokens + t.outputTokens),
      hint: `${formatTokens(t.inputTokens)} masuk · ${formatTokens(t.outputTokens)} keluar`,
      icon: FiCpu,
    },
    {
      label: `Biaya ${period}`,
      value: formatUsd(t.costUsd),
      hint: unpriced ? UNPRICED_HINT : undefined,
      icon: FiDollarSign,
      color: unpriced ? 'warn' : 'blue',
    },
    ...audio,
  ];
}

/** Today and month stat tiles plus a warning listing models that have no price yet. */
export function UsageStats({ report }: { report: UsageReport }) {
  const unpriced = report.unpricedModels.length > 0;
  return (
    <Stack gap="sm">
      <Group gap="xs">
        <Text fw={600}>Hari ini</Text>
        <Text size="xs" c="dimmed">
          zona waktu {report.zone}
        </Text>
      </Group>
      <SimpleGrid cols={{ base: 2, md: 4 }} spacing="sm">
        {tiles('hari ini', report.today, unpriced).map((t) => (
          <StatTile key={t.label} {...t} />
        ))}
      </SimpleGrid>
      <Text fw={600}>Bulan ini</Text>
      <SimpleGrid cols={{ base: 2, md: 4 }} spacing="sm">
        {tiles('bulan ini', report.month, unpriced).map((t) => (
          <StatTile key={t.label} {...t} />
        ))}
      </SimpleGrid>
      {unpriced && (
        <Alert
          color="warn"
          icon={<FiAlertTriangle size="1.25em" aria-hidden />}
          title="Tarif belum diisi"
        >
          <Text size="sm">
            Biaya belum menghitung model ini: {report.unpricedModels.join(', ')}. Isi di bagian
            Tarif model di bawah.
          </Text>
        </Alert>
      )}
    </Stack>
  );
}
