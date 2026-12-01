/**
 * Client for `/api/ai-providers/{usage,prices,policy}` (/dev/ai-usage): the usage report, model
 * prices and the limits policy, plus the mutation hooks. Plain `fetch` via `apiRequest`.
 */
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, jsonRequest } from './http';
import { useApiMutation } from './use-api-mutation';

const BASE = '/api/ai-providers';
export const AI_USAGE_RANGE = '14d';
export const AI_USAGE_KEY = ['ai-usage'] as const;
export const AI_USAGE_ERRORS_KEY = ['ai-usage', 'errors'] as const;
export const AI_PRICES_KEY = ['ai-usage', 'prices'] as const;
export const AI_POLICY_KEY = ['ai-usage', 'policy'] as const;
export const AI_ERRORS_PAGE_SIZE = 20;

/** Sums of one period (today or the month). */
export type Totals = {
  calls: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  audioSeconds: number;
  costUsd: number;
};
/** One day of the zero-filled series, oldest first. */
export type DailyPoint = {
  date: string;
  calls: number;
  tokens: number;
  audioSeconds: number;
  costUsd: number;
  errors: number;
};
/** Usage of one AI feature; `costUsd` null when its models have no price. */
export type FeatureUsage = {
  feature: string;
  calls: number;
  tokens: number;
  audioSeconds: number;
  costUsd: number | null;
  errors: number;
};
/** Usage of one model; `priced` false when no price row exists. */
export type ModelUsage = {
  model: string;
  adapter: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  audioSeconds: number;
  costUsd: number | null;
  priced: boolean;
};
/** Response of `GET /usage`. */
export type UsageReport = {
  range: number;
  zone: string;
  today: Totals;
  month: Totals;
  daily: DailyPoint[];
  byFeature: FeatureUsage[];
  byModel: ModelUsage[];
  unpricedModels: string[];
};
/** One failed AI call in the recent-errors list. */
export type UsageErrorItem = {
  id: string;
  createdAt: string;
  feature: string;
  adapter: string;
  model: string;
  source: string;
  attempt: number;
  failureKind: string | null;
  httpStatus: number | null;
  latencyMs: number;
};
/** One page of recent errors. */
export type UsageErrorsPage = { items: UsageErrorItem[]; nextCursor: string | null };
/** Price of one model in USD per million tokens. */
export type ModelPrice = {
  id: string;
  model: string;
  inputUsdPerMtok: number;
  outputUsdPerMtok: number;
  /** Speech-to-text models only; null for token-priced ones. */
  usdPerAudioMinute: number | null;
  updatedAt: string;
};
/** Body of a price create/update. */
export type PriceInput = Pick<ModelPrice, 'model' | 'inputUsdPerMtok' | 'outputUsdPerMtok'> & {
  usdPerAudioMinute?: number | null;
};
/** The limits policy; null / absent means "no limit". */
export type AiPolicyView = {
  featureDailyCalls: Record<string, number | null>;
  globalDailyTokenCap: number | null;
  assistantDailyMessages: Record<string, number>;
  assistantRetentionDays: number;
  assistantTone: string | null;
  updatedAt: string | null;
};
/** Body of a policy save: any subset of the policy without `updatedAt`. */
export type AiPolicyPatch = Partial<Omit<AiPolicyView, 'updatedAt'>>;
/** Response of `GET /policy`. */
export type PolicyResponse = { policy: AiPolicyView; features: string[]; roles: string[] };

/** Loads the usage report for the last 14 days. */
export const fetchUsage = () => apiRequest<UsageReport>(`${BASE}/usage?range=${AI_USAGE_RANGE}`);
/** Loads one page of recent errors after `cursor`. */
export const fetchUsageErrors = (cursor: string | null) => {
  const q = new URLSearchParams({ limit: String(AI_ERRORS_PAGE_SIZE) });
  if (cursor) q.set('cursor', cursor);
  return apiRequest<UsageErrorsPage>(`${BASE}/usage/errors?${q}`);
};
/** Loads all model prices. */
export const fetchPrices = () => apiRequest<{ items: ModelPrice[] }>(`${BASE}/prices`);
/** Loads the limits policy with the feature and role names to render. */
export const fetchPolicy = () => apiRequest<PolicyResponse>(`${BASE}/policy`);

/** Create-or-update (by model) and delete of prices, with toasts, loading flags and a refresh. */
export function usePriceActions() {
  const qc = useQueryClient();
  // Prices change the cost columns and the "tarif belum diisi" hint, so the report refreshes too.
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: AI_PRICES_KEY }),
      qc.invalidateQueries({ queryKey: AI_USAGE_KEY, exact: true }),
    ]);
  };
  const save = useApiMutation({
    mutationFn: ({ id, input }: { id: string | null; input: PriceInput }) =>
      apiRequest<{ item: ModelPrice }>(
        id ? `${BASE}/prices/${id}` : `${BASE}/prices`,
        jsonRequest('PUT', input),
      ),
    successMessage: 'Tarif model tersimpan.',
    errorTitle: 'Gagal menyimpan tarif model',
    onSuccess: refresh,
  });
  const remove = useApiMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: true }>(`${BASE}/prices/${id}`, jsonRequest('DELETE')),
    successMessage: 'Tarif model dihapus.',
    errorTitle: 'Gagal menghapus tarif model',
    onSuccess: refresh,
  });
  return { save, remove };
}

/** Saves the limits policy and refreshes the cached copy. */
export function usePolicyActions() {
  const qc = useQueryClient();
  return useApiMutation({
    mutationFn: (patch: AiPolicyPatch) =>
      apiRequest<{ policy: AiPolicyView }>(`${BASE}/policy`, jsonRequest('PUT', patch)),
    successMessage: 'Batas pemakaian AI tersimpan.',
    errorTitle: 'Gagal menyimpan batas pemakaian',
    onSuccess: () => qc.invalidateQueries({ queryKey: AI_POLICY_KEY }),
  });
}
