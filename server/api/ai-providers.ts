/**
 * AI provider settings (super-admin only): which provider, model and key each AI feature uses.
 * Keys are encrypted at rest and never leave the server; responses carry only `hasKey` + last four.
 * The connection test lives in `./ai-providers.test-call`.
 */
import { Elysia, status } from 'elysia';
import { allowPrivateUrls, checkBaseUrl } from '../ai/ai.base-url';
import { masterKeyReady } from '../ai/ai.crypto';
import { AI_FEATURE_LABEL, type AiFeature } from '../ai/ai.features';
import { isKeylessAllowed, KEY_REQUIRED_MESSAGE, sameOrigin } from '../ai/ai.key-policy';
import { aiProvidersOverview } from '../ai/ai.overview';
import { invalidateAiSlots } from '../ai/ai.resolve';
import { deleteSlot, getSlot, upsertSlot } from '../ai/ai.slots.repo';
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
    return aiProvidersOverview();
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
      if (!check.ok) return status(422, { error: check.reason, code: check.code });

      const newKey = body.apiKey?.trim() || undefined;
      // The stored key is kept only for the same origin; a new host needs a new key (or none, if keyless).
      let clearKey = body.clearKey;
      const saved = await getSlot(feature);
      if (saved && !newKey && !sameOrigin(saved.baseUrl, baseUrl)) {
        if (isKeylessAllowed(body.preset, body.adapter)) clearKey = true;
        else if (!clearKey) {
          return status(422, { error: KEY_REQUIRED_MESSAGE, code: 'AI_KEY_REQUIRED' });
        }
      }
      const row = await upsertSlot(
        {
          feature,
          adapter: body.adapter,
          preset: body.preset,
          baseUrl,
          model: body.model.trim(),
          apiKey: newKey,
          clearKey,
          authHeader: body.authHeader ?? null,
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
          keyChanged: Boolean(newKey) || Boolean(clearKey),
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
