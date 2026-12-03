/**
 * Client for `/api/ai-providers` (/dev/ai): the overview, save, delete and connection test, plus
 * `useAiProviderActions`. Plain `fetch` via `apiRequest` so a failure throws `ApiError`.
 */
import type { AiAdapter, AiFeature, AiPreset } from '@server/ai/ai.features';
import type { AiProvidersOverview } from '@server/ai/ai.overview';
import type { SlotView } from '@server/ai/ai.slots.view';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { confirmAction } from '~/components/ui/confirmAction';
import { notify } from '~/components/ui/notify';
import { useT } from '~/i18n';
import { apiRequest, jsonRequest } from './http';
import { useApiMutation } from './use-api-mutation';

export type { AiProvidersOverview, SlotView };
export type ProviderRow = AiProvidersOverview['features'][number];

export const AI_PROVIDERS_KEY = ['ai-providers'] as const;
const BASE = '/api/ai-providers';

export type SlotForm = {
  preset: AiPreset;
  adapter: AiAdapter;
  baseUrl: string;
  model: string;
  /** Empty keeps the stored key. */
  apiKey?: string;
  clearKey?: boolean;
  /** Header the key is sent in; null = automatic. */
  authHeader?: 'x-api-key' | 'bearer' | null;
  /** Compatibility mode: the system prompt travels in the first user message. */
  systemInUser?: boolean;
  timeoutMs?: number | null;
  maxTokens?: number | null;
  enabled: boolean;
};
export type TestResult = {
  ok: boolean;
  latencyMs: number;
  reason?: string;
  /** Set when the provider answered but ignored the system prompt (see `ai.provider-test.ts`). */
  code?: 'system_ignored' | 'instructions_ignored';
  httpStatus?: number;
};

export const fetchAiProviders = () => apiRequest<AiProvidersOverview>(BASE);
const saveSlot = (feature: AiFeature, form: SlotForm) =>
  apiRequest<SlotView>(`${BASE}/${feature}`, jsonRequest('PUT', form));
const removeSlot = (feature: AiFeature) =>
  apiRequest<{ ok: true }>(`${BASE}/${feature}`, jsonRequest('DELETE'));
const testSlot = (feature: AiFeature, form?: Partial<SlotForm>) =>
  apiRequest<TestResult>(`${BASE}/${feature}/test`, jsonRequest('POST', form));

const COMPAT_KEY = {
  system_ignored: 'systemIgnored',
  instructions_ignored: 'instructionsIgnored',
} as const;

/** Save, test and delete with loading flags, toasts, the T2 delete confirmation and a refresh of the overview. */
export function useAiProviderActions() {
  const qc = useQueryClient();
  const speakersCopy = useT('aiSpeakers').slot;
  const compatCopy = useT('aiCompat');
  const refresh = () => qc.invalidateQueries({ queryKey: AI_PROVIDERS_KEY });
  const [testingFeature, setTestingFeature] = useState<AiFeature | null>(null);

  const save = useApiMutation({
    mutationFn: ({ feature, form }: { feature: AiFeature; form: SlotForm }) =>
      saveSlot(feature, form),
    successMessage: 'Pengaturan AI tersimpan.',
    errorTitle: 'Gagal menyimpan pengaturan AI',
    onSuccess: refresh,
  });
  const remove = useApiMutation({
    mutationFn: (feature: AiFeature) => removeSlot(feature),
    // Speaker separation has no Default or env fallback, so its slot says what really happens.
    successMessage: (_data, feature) =>
      feature === 'meeting_speakers'
        ? speakersCopy.removed
        : 'Slot dihapus. Fitur ini kembali memakai Default atau env.',
    errorTitle: 'Gagal menghapus slot AI',
    onSuccess: refresh,
  });
  const test = useApiMutation({
    mutationFn: ({ feature, form }: { feature: AiFeature; form?: Partial<SlotForm> }) =>
      testSlot(feature, form),
    errorTitle: 'Gagal menguji koneksi',
    onSuccess: refresh,
  });

  /** Runs a test and reports the verdict in a toast; the unsaved form is sent when given. */
  async function runTest(feature: AiFeature, form?: Partial<SlotForm>) {
    setTestingFeature(feature);
    const res = await test.run({ feature, form });
    setTestingFeature(null);
    if (!res.ok) return;
    if (res.data.ok) notify.success(`Koneksi berhasil (${res.data.latencyMs} ms).`);
    else {
      const reason =
        (res.data.code && compatCopy[COMPAT_KEY[res.data.code]]) ||
        (res.data.reason ?? 'Penyedia tidak menjawab dengan benar.');
      notify.error(
        'Koneksi gagal',
        res.data.httpStatus ? `${reason} (HTTP ${res.data.httpStatus})` : reason,
      );
    }
  }

  function confirmRemove(row: ProviderRow) {
    confirmAction({
      title: `Hapus pengaturan "${row.label}"?`,
      body:
        row.feature === 'meeting_speakers'
          ? speakersCopy.removeBody
          : 'Fitur ini akan kembali memakai Default atau env. Key yang tersimpan ikut terhapus permanen.',
      confirmLabel: 'Hapus slot',
      danger: true,
      onConfirm: () => void remove.run(row.feature),
    });
  }

  return { save, remove, testingFeature, runTest, confirmRemove };
}
