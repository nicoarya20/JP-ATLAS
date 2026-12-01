import { ActionIcon, Button, Group, Paper, Stack, Text, Tooltip } from '@mantine/core';
import { FiCpu, FiPlay, FiSettings, FiTrash2 } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { ResponsiveTable } from '~/components/ui/ResponsiveTable';
import type { AiProvidersOverview, ProviderRow } from '~/lib/ai-providers-api';
import { ADAPTER_LABEL } from '~/lib/ai-providers-presets';
import { useTimeFormat } from '~/lib/time-format';
import { AiBreakerBadge } from './AiBreakerBadge';
import type { FailoverRow } from './ai-slot.api';
import { AiSourceBadge } from './AiSourceBadge';

type Props = {
  data: AiProvidersOverview;
  testing: string | null;
  onEdit: (row: ProviderRow) => void;
  onTest: (row: ProviderRow) => void;
  onDelete: (row: ProviderRow) => void;
};

const keyText = (row: ProviderRow) =>
  row.slot?.hasKey && row.slot.keyLast4 ? `••••${row.slot.keyLast4}` : '—';

function TestedText({ row }: { row: ProviderRow }) {
  const { dateTime } = useTimeFormat();
  const slot = row.slot;
  if (!slot?.lastTestedAt)
    return (
      <Text size="sm" c="dimmed">
        Belum diuji
      </Text>
    );
  return (
    <Stack gap={0}>
      <Text size="sm" c={slot.lastTestOk ? 'ok' : 'danger'} fw={600}>
        {slot.lastTestOk ? 'Berhasil' : 'Gagal'}
      </Text>
      <Text size="xs" c="dimmed">
        {slot.lastTestOk
          ? dateTime(slot.lastTestedAt)
          : (slot.lastTestReason ?? dateTime(slot.lastTestedAt))}
      </Text>
    </Stack>
  );
}

function RowActions({
  row,
  testing,
  onEdit,
  onTest,
  onDelete,
}: Omit<Props, 'data'> & { row: ProviderRow }) {
  const canTest = row.slot !== null;
  return (
    <Group gap="xs" wrap="nowrap" justify="flex-end" style={{ flexShrink: 0 }}>
      <Button
        size="xs"
        variant="light"
        leftSection={<FiSettings size="1.25em" aria-hidden />}
        onClick={() => onEdit(row)}
      >
        Atur
      </Button>
      <Tooltip label={canTest ? 'Uji koneksi slot ini' : 'Simpan pengaturan dulu untuk menguji'}>
        <Button
          size="xs"
          variant="default"
          leftSection={<FiPlay size="1.25em" aria-hidden />}
          loading={testing === row.feature}
          disabled={!canTest}
          onClick={() => onTest(row)}
        >
          Uji
        </Button>
      </Tooltip>
      <Tooltip label={canTest ? 'Hapus slot' : 'Belum ada slot untuk dihapus'}>
        <ActionIcon
          variant="subtle"
          color="danger"
          aria-label={`Hapus slot ${row.label}`}
          disabled={!canTest}
          onClick={() => onDelete(row)}
        >
          <FiTrash2 size="1.25em" aria-hidden />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

/** The five AI features as a table (desktop) or cards (mobile), with the settings, test and delete actions. */
export function AiProviderTable({ data, ...actions }: Props) {
  return (
    <ResponsiveTable
      label="Pengaturan penyedia AI per fitur"
      rows={data.features}
      getRowKey={(r) => r.feature}
      empty={
        <EmptyState
          icon={FiCpu}
          title="Belum ada fitur AI"
          description="Daftar fitur tidak terbaca. Muat ulang halaman."
        />
      }
      columns={[
        {
          key: 'feature',
          header: 'Fitur',
          cell: (r) => (
            <Text fw={600} size="sm">
              {r.label}
            </Text>
          ),
        },
        { key: 'source', header: 'Sumber aktif', cell: (r) => <AiSourceBadge row={r} /> },
        {
          key: 'breaker',
          header: 'Status slot utama',
          hideBelow: 'md',
          cell: (r) => <AiBreakerBadge view={(r as FailoverRow).breaker?.primary} />,
        },
        {
          key: 'adapter',
          header: 'Adapter',
          hideBelow: 'md',
          cell: (r) => <Text size="sm">{r.slot ? ADAPTER_LABEL[r.slot.adapter] : '—'}</Text>,
        },
        {
          key: 'model',
          header: 'Model',
          hideBelow: 'md',
          cell: (r) => <Text size="sm">{r.slot?.model ?? '—'}</Text>,
        },
        {
          key: 'key',
          header: 'Kunci',
          hideBelow: 'md',
          cell: (r) => (
            <Text size="sm" ff="monospace">
              {keyText(r)}
            </Text>
          ),
        },
        {
          key: 'tested',
          header: 'Uji terakhir',
          hideBelow: 'md',
          cell: (r) => <TestedText row={r} />,
        },
        {
          key: 'actions',
          header: 'Aksi',
          align: 'right',
          cell: (r) => <RowActions row={r} {...actions} />,
        },
      ]}
      renderCard={(r) => (
        <Stack gap="xs">
          <Group justify="space-between" align="flex-start" wrap="wrap">
            <Text fw={600}>{r.label}</Text>
            <AiSourceBadge row={r} />
          </Group>
          <Text size="xs" c="dimmed">
            {r.slot
              ? `${ADAPTER_LABEL[r.slot.adapter]} · ${r.slot.model} · ${keyText(r)}`
              : 'Belum ada pengaturan sendiri'}
          </Text>
          <TestedText row={r} />
          <RowActions row={r} {...actions} />
        </Stack>
      )}
    />
  );
}

/** Read-only card for the `SIMPLE_PM_AI*` env fallback. */
export function EnvProviderCard({ env }: { env: AiProvidersOverview['env'] }) {
  return (
    <Paper withBorder p="md">
      <Stack gap={4}>
        <Text fw={600}>Cadangan dari env (SIMPLE_PM_AI)</Text>
        {env.configured ? (
          <Text size="sm">
            {env.provider} · {env.model} ·{' '}
            <Text span ff="monospace">
              ••••{env.keyLast4}
            </Text>
          </Text>
        ) : (
          <Text size="sm" c="dimmed">
            Tidak diatur. Fitur tanpa slot di database tidak aktif.
          </Text>
        )}
        <Text size="xs" c="dimmed">
          Hanya-baca. Ubah lewat variabel lingkungan server dan restart.
        </Text>
      </Stack>
    </Paper>
  );
}
