/**
 * Role-aware client for the backup ("Cadangan") slot of /dev/ai and the failover event feed.
 * Mirrors `useAiProviderActions` (primary) but sends `?role=backup`.
 */

import type { BreakerView } from '@server/ai/ai.breaker';
import type { AiFeature } from '@server/ai/ai.features';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { confirmAction } from '~/components/ui/confirmAction';
import { notify } from '~/components/ui/notify';
import {
  AI_PROVIDERS_KEY,
  type AiProvidersOverview,
  type ProviderRow,
  type SlotForm,
  type SlotView,
  type TestResult,
} from '~/lib/ai-providers-api';
import { apiRequest, jsonRequest } from '~/lib/http';
import { useApiMutation } from '~/lib/use-api-mutation';

const BASE = '/api/ai-providers';
const ROLE = '?role=backup';

export type { BreakerView };
export type BreakerPair = { primary: BreakerView | null; backup: BreakerView | null };
/** A feature row as the server sends it once C1 lands; `backup`/`breaker` are tolerated as missing. */
export type FailoverRow = ProviderRow & { backup?: SlotView | null; breaker?: BreakerPair };
export type FailoverOverview = Omit<AiProvidersOverview, 'features'> & { features: FailoverRow[] };

export type FailoverEvent = {
  id: string;
  createdAt: string;
  feature: string;
  featureLabel: string;
  turnId: string | null;
  fromSlotId: string | null;
  toSlotId: string | null;
  failureKind: string;
  httpStatus: number | null;
  outcome: 'recovered' | 'exhausted';
};
export type FailoverPage = { items: FailoverEvent[]; nextCursor: string | null };

export const FAILOVERS_KEY = ['ai-providers', 'failovers'] as const;
const FAILOVER_PAGE_SIZE = 20;

export const fetchFailovers = (cursor?: string | null) => {
  const q = new URLSearchParams({ limit: String(FAILOVER_PAGE_SIZE) });
  if (cursor) q.set('cursor', cursor);
  return apiRequest<FailoverPage>(`${BASE}/failovers?${q}`);
};

/** The backup slot of a feature shaped as a primary row, so the shared slot form can edit it. */
export const backupAsRow = (row: FailoverRow): ProviderRow => ({
  ...row,
  slot: row.backup ?? null,
});

/** Save, test and delete of the backup slot with loading flags, toasts and the T2 delete confirmation. */
export function useBackupActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: AI_PROVIDERS_KEY });
  const [testingFeature, setTestingFeature] = useState<AiFeature | null>(null);

  const save = useApiMutation({
    mutationFn: ({ feature, form }: { feature: AiFeature; form: SlotForm }) =>
      apiRequest<SlotView>(`${BASE}/${feature}${ROLE}`, jsonRequest('PUT', form)),
    successMessage: 'Slot cadangan tersimpan.',
    errorTitle: 'Gagal menyimpan slot cadangan',
    onSuccess: refresh,
  });
  const remove = useApiMutation({
    mutationFn: (feature: AiFeature) =>
      apiRequest<{ ok: true }>(`${BASE}/${feature}${ROLE}`, jsonRequest('DELETE')),
    successMessage: 'Slot cadangan dihapus.',
    errorTitle: 'Gagal menghapus slot cadangan',
    onSuccess: refresh,
  });
  const test = useApiMutation({
    mutationFn: ({ feature, form }: { feature: AiFeature; form?: Partial<SlotForm> }) =>
      apiRequest<TestResult>(`${BASE}/${feature}/test${ROLE}`, jsonRequest('POST', form)),
    errorTitle: 'Gagal menguji koneksi cadangan',
    onSuccess: refresh,
  });

  async function runTest(feature: AiFeature, form?: Partial<SlotForm>) {
    setTestingFeature(feature);
    const res = await test.run({ feature, form });
    setTestingFeature(null);
    if (!res.ok) return;
    if (res.data.ok) notify.success(`Koneksi cadangan berhasil (${res.data.latencyMs} ms).`);
    else {
      const reason = res.data.reason ?? 'Penyedia tidak menjawab dengan benar.';
      notify.error(
        'Koneksi cadangan gagal',
        res.data.httpStatus ? `${reason} (HTTP ${res.data.httpStatus})` : reason,
      );
    }
  }

  function confirmRemove(row: ProviderRow) {
    confirmAction({
      title: `Hapus slot cadangan "${row.label}"?`,
      body: 'Bila slot utama gagal, fitur ini tidak lagi punya cadangan. Key yang tersimpan ikut terhapus permanen.',
      confirmLabel: 'Hapus slot cadangan',
      danger: true,
      onConfirm: () => void remove.run(row.feature),
    });
  }

  return { save, remove, testingFeature, runTest, confirmRemove };
}
