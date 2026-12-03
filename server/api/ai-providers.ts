/**
 * AI provider settings (super-admin only): which provider, model and key each AI feature uses.
 * Keys are encrypted at rest and never leave the server; responses carry only `hasKey` + last four.
 * The connection test lives in `./ai-providers.test-call`.
 */
import { Elysia, status } from 'elysia';
import { AI_FEATURE_LABEL, type AiFeature, type AiSlotRole } from '../ai/ai.features';
import { aiProvidersOverview } from '../ai/ai.overview';
import { removeSlot, saveSlot } from '../ai/ai.slots.save';
import { toSlotView } from '../ai/ai.slots.view';
import { AUDIT_ACTIONS, audit } from '../audit';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';
import { FeatureParams, RoleQuery, SlotBody } from './ai-providers.schema';

/** Host of a base URL for audit meta; the path and credentials are left out. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'invalid';
  }
}

const roleSuffix = (role: AiSlotRole) => (role === 'backup' ? ' (cadangan)' : '');

export const aiProvidersApi = new Elysia({ prefix: '/ai-providers' })
  .get('/', async ({ request }) => {
    await requireRole(request, ROLES.SUPER_ADMIN);
    return aiProvidersOverview();
  })
  .put(
    '/:feature',
    async ({ request, params, query, body }) => {
      const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
      const feature: AiFeature = params.feature;
      const role: AiSlotRole = query.role ?? 'primary';
      const res = await saveSlot(feature, role, body, user.id);
      if (!res.ok) return status(res.httpStatus, { error: res.error, code: res.code });
      const { row, baseUrl, keyChanged } = res;
      void audit({
        actor: user,
        headers: request.headers,
        action: AUDIT_ACTIONS.AI_PROVIDER_UPDATE,
        targetType: 'ai_provider',
        targetId: feature,
        summary: `Penyedia AI "${AI_FEATURE_LABEL[feature]}"${roleSuffix(role)} diubah (${row.preset}, ${row.model})`,
        meta: {
          feature,
          role,
          adapter: row.adapter,
          host: hostOf(baseUrl),
          model: row.model,
          keyChanged,
          systemInUser: row.systemInUser,
        },
      });
      return toSlotView(row);
    },
    { params: FeatureParams, query: RoleQuery, body: SlotBody },
  )
  .delete(
    '/:feature',
    async ({ request, params, query }) => {
      const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
      const feature: AiFeature = params.feature;
      const role: AiSlotRole = query.role ?? 'primary';
      const existing = await removeSlot(feature, role);
      if (!existing) {
        return status(404, {
          error:
            role === 'backup'
              ? 'Fitur ini belum punya penyedia cadangan.'
              : 'Fitur ini belum punya pengaturan sendiri.',
          code: 'NOT_FOUND',
        });
      }
      void audit({
        actor: user,
        headers: request.headers,
        action: AUDIT_ACTIONS.AI_PROVIDER_DELETE,
        targetType: 'ai_provider',
        targetId: feature,
        summary: `Penyedia AI "${AI_FEATURE_LABEL[feature]}"${roleSuffix(role)} dihapus`,
        meta: {
          feature,
          role,
          adapter: existing.adapter,
          host: hostOf(existing.baseUrl),
          model: existing.model,
          keyChanged: Boolean(existing.keyCiphertext),
        },
      });
      return { ok: true };
    },
    { params: FeatureParams, query: RoleQuery },
  );
