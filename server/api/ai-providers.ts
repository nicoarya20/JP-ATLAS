/**
 * AI provider settings (super-admin only): which provider, model and key each AI feature uses.
 * Keys are encrypted at rest and never leave the server; responses carry only `hasKey` + last four.
 * The connection test lives in `./ai-providers.test-call`.
 */
import { Elysia, status } from 'elysia';
import { allowPrivateUrls, checkBaseUrl } from '../ai/ai.base-url';
import { masterKeyReady } from '../ai/ai.crypto';
import { AI_FEATURE_LABEL, AI_FEATURES, type AiFeature } from '../ai/ai.features';
import { describeSources, invalidateAiSlots } from '../ai/ai.resolve';
import { deleteSlot, getSlot, listSlots, upsertSlot } from '../ai/ai.slots.repo';
import { toSlotView } from '../ai/ai.slots.view';
import { AUDIT_ACTIONS, audit } from '../audit';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';
import { FeatureParams, SlotBody } from './ai-providers.schema';

/** Host of a base URL for audit meta; the path and credentials are left out. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'invalid';
  }
}

export const aiProvidersApi = new Elysia({ prefix: '/ai-providers' })
  .get('/', async ({ request }) => {
    await requireRole(request, ROLES.SUPER_ADMIN);
    const [sources, slots] = await Promise.all([describeSources(), listSlots()]);
    const primary = new Map(slots.filter((s) => s.role === 'primary').map((s) => [s.feature, s]));
    return {
      masterKeyReady: sources.masterKeyReady,
      allowPrivateUrls: allowPrivateUrls(),
      env: sources.env,
      features: AI_FEATURES.map((feature) => {
        const state = sources.features.find((f) => f.feature === feature);
        const slot = primary.get(feature);
        return {
          feature,
          label: AI_FEATURE_LABEL[feature],
          active: state?.active ?? 'none',
          usable: state?.usable ?? false,
          problem: state?.problem ?? null,
          slot: slot ? toSlotView(slot) : null,
        };
      }),
    };
  })
  .put(
    '/:feature',
    async ({ request, params, body }) => {
      const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
      const feature: AiFeature = params.feature;
      if (!masterKeyReady()) {
        return status(503, {
          error:
            'Kunci utama enkripsi (SIMPLE_PM_AI_MASTER_KEY) belum diatur, jadi key belum bisa disimpan.',
          code: 'AI_MASTER_KEY_MISSING',
        });
      }
      const baseUrl = body.baseUrl.trim();
      const check = await checkBaseUrl(baseUrl, { allowPrivate: allowPrivateUrls() });
      if (!check.ok) return status(422, { error: check.reason, code: 'AI_BASE_URL_BLOCKED' });

      const newKey = body.apiKey?.trim() || undefined;
      const row = await upsertSlot(
        {
          feature,
          adapter: body.adapter,
          preset: body.preset,
          baseUrl,
          model: body.model.trim(),
          apiKey: newKey,
          clearKey: body.clearKey,
          timeoutMs: body.timeoutMs ?? null,
          maxTokens: body.maxTokens ?? null,
          enabled: body.enabled,
        },
        user.id,
      );
      invalidateAiSlots();
      void audit({
        actor: user,
        headers: request.headers,
        action: AUDIT_ACTIONS.AI_PROVIDER_UPDATE,
        targetType: 'ai_provider',
        targetId: feature,
        summary: `Penyedia AI "${AI_FEATURE_LABEL[feature]}" diubah (${row.preset}, ${row.model})`,
        meta: {
          feature,
          adapter: row.adapter,
          host: hostOf(baseUrl),
          model: row.model,
          keyChanged: Boolean(newKey) || Boolean(body.clearKey),
        },
      });
      return toSlotView(row);
    },
    { params: FeatureParams, body: SlotBody },
  )
  .delete(
    '/:feature',
    async ({ request, params }) => {
      const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
      const feature: AiFeature = params.feature;
      const existing = await getSlot(feature);
      if (!existing || !(await deleteSlot(feature))) {
        return status(404, {
          error: 'Fitur ini belum punya pengaturan sendiri.',
          code: 'NOT_FOUND',
        });
      }
      invalidateAiSlots();
      void audit({
        actor: user,
        headers: request.headers,
        action: AUDIT_ACTIONS.AI_PROVIDER_DELETE,
        targetType: 'ai_provider',
        targetId: feature,
        summary: `Penyedia AI "${AI_FEATURE_LABEL[feature]}" dihapus`,
        meta: {
          feature,
          adapter: existing.adapter,
          host: hostOf(existing.baseUrl),
          model: existing.model,
          keyChanged: Boolean(existing.keyCiphertext),
        },
      });
      return { ok: true };
    },
    { params: FeatureParams },
  );
