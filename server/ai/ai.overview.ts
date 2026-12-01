/** The overview the /dev/ai page and `GET /api/ai-providers` share; never carries key material. */
import { allowPrivateUrls } from './ai.base-url';
import { type BreakerView, breakerView } from './ai.breaker';
import { AI_FEATURE_LABEL, AI_FEATURES } from './ai.features';
import { describeSources } from './ai.resolve';
import { listSlots } from './ai.slots.repo';
import { toSlotView } from './ai.slots.view';

/** Master key state, the env fallback and one row per feature. */
export async function aiProvidersOverview() {
  const [sources, slots] = await Promise.all([describeSources(), listSlots()]);
  const primary = new Map(slots.filter((s) => s.role === 'primary').map((s) => [s.feature, s]));
  const backup = new Map(slots.filter((s) => s.role === 'backup').map((s) => [s.feature, s]));
  const breaker = (id: string | undefined): BreakerView | null => (id ? breakerView(id) : null);
  return {
    masterKeyReady: sources.masterKeyReady,
    allowPrivateUrls: allowPrivateUrls(),
    env: sources.env,
    features: AI_FEATURES.map((feature) => {
      const state = sources.features.find((f) => f.feature === feature);
      const slot = primary.get(feature);
      const spare = backup.get(feature);
      return {
        feature,
        label: AI_FEATURE_LABEL[feature],
        active: state?.active ?? ('none' as const),
        usable: state?.usable ?? false,
        problem: state?.problem ?? null,
        slot: slot ? toSlotView(slot) : null,
        backup: spare ? toSlotView(spare) : null,
        breaker: { primary: breaker(slot?.id), backup: breaker(spare?.id) },
      };
    }),
  };
}

export type AiProvidersOverview = Awaited<ReturnType<typeof aiProvidersOverview>>;
