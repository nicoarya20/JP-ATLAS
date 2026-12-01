import { ActionIcon, Alert, Button, Group, Skeleton, Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FiAlertCircle, FiDollarSign, FiEdit2, FiPlus, FiTrash2 } from 'react-icons/fi';
import { TruncatedText } from '~/components/logs/TruncatedText';
import { confirmAction } from '~/components/ui/confirmAction';
import { EmptyState } from '~/components/ui/EmptyState';
import { ResponsiveTable } from '~/components/ui/ResponsiveTable';
import { SectionCard } from '~/components/ui/SectionCard';
import {
  AI_PRICES_KEY,
  fetchPrices,
  type ModelPrice,
  type PriceInput,
  usePriceActions,
} from '~/lib/ai-usage-api';
import { formatUsd } from '~/lib/ai-usage-format';
import { describeApiError } from '~/lib/http';
import { PriceModal } from './PriceModal';

/** "Tarif model" card: list of prices with add, edit and delete (T2 confirm). */
export function PriceSection() {
  const q = useQuery({ queryKey: AI_PRICES_KEY, queryFn: fetchPrices });
  const { save, remove } = usePriceActions();
  const [modal, setModal] = useState<{ editing: ModelPrice | null } | null>(null);
  const items = q.data?.items ?? [];

  const submit = async (input: PriceInput) => {
    const res = await save.run({ id: modal?.editing?.id ?? null, input });
    if (res.ok) setModal(null);
  };
  const askDelete = (p: ModelPrice) =>
    confirmAction({
      title: `Hapus tarif ${p.model}?`,
      body: 'Biaya model ini tidak dihitung lagi sampai tarifnya diisi ulang. Data ini akan dihapus permanen.',
      confirmLabel: 'Hapus tarif',
      danger: true,
      onConfirm: () => void remove.run(p.id),
    });

  return (
    <SectionCard
      title="Tarif model"
      subtitle="Harga USD per 1 juta token, dipakai untuk menghitung biaya"
    >
      <Group>
        <Button
          leftSection={<FiPlus size="1.25em" aria-hidden />}
          onClick={() => setModal({ editing: null })}
        >
          Tambah tarif
        </Button>
      </Group>
      {q.isPending && <Skeleton h={80} />}
      {q.isError && (
        <Alert
          color="danger"
          icon={<FiAlertCircle size="1.25em" aria-hidden />}
          title="Gagal memuat tarif"
        >
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{describeApiError(q.error)}</Text>
            <Button
              size="xs"
              variant="default"
              loading={q.isFetching}
              onClick={() => void q.refetch()}
            >
              Coba lagi
            </Button>
          </Stack>
        </Alert>
      )}
      {q.data && (
        <ResponsiveTable
          label="Tarif model AI"
          rows={items}
          getRowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={FiDollarSign}
              title="Belum ada tarif"
              description="Tambah tarif agar biaya model terhitung."
            />
          }
          columns={[
            {
              key: 'model',
              header: 'Model',
              cell: (r) => <TruncatedText>{r.model}</TruncatedText>,
            },
            {
              key: 'in',
              header: 'Input / 1 jt',
              align: 'right',
              cell: (r) => formatUsd(r.inputUsdPerMtok),
            },
            {
              key: 'out',
              header: 'Output / 1 jt',
              align: 'right',
              cell: (r) => formatUsd(r.outputUsdPerMtok),
            },
            {
              key: 'act',
              header: 'Aksi',
              align: 'right',
              cell: (r) => (
                <Actions
                  row={r}
                  onEdit={() => setModal({ editing: r })}
                  onDelete={() => askDelete(r)}
                />
              ),
            },
          ]}
          renderCard={(r) => (
            <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
              <Stack gap={4} miw={0} flex={1}>
                <TruncatedText fw={600}>{r.model}</TruncatedText>
                <Text size="xs" c="dimmed">
                  Input {formatUsd(r.inputUsdPerMtok)} · Output {formatUsd(r.outputUsdPerMtok)} per
                  1 jt
                </Text>
              </Stack>
              <Actions
                row={r}
                onEdit={() => setModal({ editing: r })}
                onDelete={() => askDelete(r)}
              />
            </Group>
          )}
        />
      )}
      <PriceModal
        opened={modal !== null}
        editing={modal?.editing ?? null}
        loading={save.loading}
        onClose={() => setModal(null)}
        onSubmit={(i) => void submit(i)}
      />
    </SectionCard>
  );
}

type ActionsProps = { row: ModelPrice; onEdit: () => void; onDelete: () => void };

function Actions({ row, onEdit, onDelete }: ActionsProps) {
  return (
    <Group gap="xs" wrap="nowrap" justify="flex-end" flex="0 0 auto">
      <ActionIcon variant="default" aria-label={`Ubah tarif ${row.model}`} onClick={onEdit}>
        <FiEdit2 size="1.25em" aria-hidden />
      </ActionIcon>
      <ActionIcon
        variant="default"
        color="danger"
        aria-label={`Hapus tarif ${row.model}`}
        onClick={onDelete}
      >
        <FiTrash2 size="1.25em" aria-hidden />
      </ActionIcon>
    </Group>
  );
}
