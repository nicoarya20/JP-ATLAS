import { ActionIcon, Button, Group, Stack, Text, Tooltip } from '@mantine/core';
import { FiCpu, FiPlay, FiSettings, FiTrash2 } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { ResponsiveTable } from '~/components/ui/ResponsiveTable';
import type { ProviderRow } from '~/lib/ai-providers-api';
import { ADAPTER_LABEL } from '~/lib/ai-providers-presets';
import { AiBreakerBadge } from './AiBreakerBadge';

type Props = {
  rows: ProviderRow[];
  testing: string | null;
  onEdit: (row: ProviderRow) => void;
  onTest: (row: ProviderRow) => void;
  onDelete: (row: ProviderRow) => void;
};

const detail = (r: ProviderRow) =>
  r.backup ? `${ADAPTER_LABEL[r.backup.adapter]} · ${r.backup.model}` : 'Belum ada cadangan';

function Actions({
  row,
  testing,
  onEdit,
  onTest,
  onDelete,
}: Omit<Props, 'rows'> & { row: ProviderRow }) {
  const has = Boolean(row.backup);
  return (
    <Group gap="xs" wrap="wrap" justify="flex-end">
      <Button
        size="xs"
        variant="light"
        leftSection={<FiSettings size="1.25em" aria-hidden />}
        onClick={() => onEdit(row)}
      >
        {has ? 'Atur' : 'Tambah'}
      </Button>
      <Tooltip label={has ? 'Uji koneksi cadangan' : 'Simpan cadangan dulu untuk menguji'}>
        <Button
          size="xs"
          variant="default"
          leftSection={<FiPlay size="1.25em" aria-hidden />}
          loading={testing === row.feature}
          disabled={!has}
          onClick={() => onTest(row)}
        >
          Uji
        </Button>
      </Tooltip>
      <Tooltip label={has ? 'Hapus slot cadangan' : 'Belum ada cadangan untuk dihapus'}>
        <ActionIcon
          variant="subtle"
          color="danger"
          aria-label={`Hapus slot cadangan ${row.label}`}
          disabled={!has}
          onClick={() => onDelete(row)}
        >
          <FiTrash2 size="1.25em" aria-hidden />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

/** Backup ("Cadangan") slot of every feature with its breaker state; used when the primary fails over. */
export function AiBackupTable({ rows, ...actions }: Props) {
  return (
    <Stack gap="xs">
      <Text fw={700} size="lg">
        Cadangan (failover)
      </Text>
      <Text size="sm" c="dimmed">
        Dipakai otomatis saat slot utama gagal karena jaringan, timeout, batas laju, atau galat
        server.
      </Text>
      <ResponsiveTable
        label="Slot cadangan AI per fitur"
        rows={rows}
        getRowKey={(r) => r.feature}
        empty={
          <EmptyState icon={FiCpu} title="Belum ada fitur AI" description="Muat ulang halaman." />
        }
        columns={[
          {
            key: 'f',
            header: 'Fitur',
            cell: (r) => (
              <Text fw={600} size="sm">
                {r.label}
              </Text>
            ),
          },
          { key: 'd', header: 'Cadangan', cell: (r) => <Text size="sm">{detail(r)}</Text> },
          {
            key: 'p',
            header: 'Status utama',
            hideBelow: 'md',
            cell: (r) => <AiBreakerBadge view={r.breaker.primary} />,
          },
          {
            key: 'b',
            header: 'Status cadangan',
            cell: (r) => <AiBreakerBadge view={r.breaker.backup} />,
          },
          {
            key: 'a',
            header: 'Aksi',
            align: 'right',
            cell: (r) => <Actions row={r} {...actions} />,
          },
        ]}
        renderCard={(r) => (
          <Stack gap="xs">
            <Text fw={600}>{r.label}</Text>
            <Text size="xs" c="dimmed">
              {detail(r)}
            </Text>
            <Group gap="xs" wrap="wrap">
              <Text size="xs">Utama:</Text>
              <AiBreakerBadge view={r.breaker.primary} />
              <Text size="xs">Cadangan:</Text>
              <AiBreakerBadge view={r.breaker.backup} />
            </Group>
            <Actions row={r} {...actions} />
          </Stack>
        )}
      />
    </Stack>
  );
}
