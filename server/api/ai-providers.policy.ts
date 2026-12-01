/**
 * AI policy: daily limits, token cap, assistant limits, retention and tone (super-admin only). Same guard pattern as `./ai-providers`: every handler starts with
 * `await requireRole(request, ROLES.SUPER_ADMIN)` from `../guard`.
 */
import { Elysia, status, t } from 'elysia';
import { type AiPolicy, getAiPolicy, updateAiPolicy } from '../ai/ai.policy.repo';
import { LIMITABLE_FEATURES, parsePolicyBody, POLICY_ROLES } from '../ai/ai.policy.validate';
import { AUDIT_ACTIONS, audit } from '../audit';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';

function toDto(p: AiPolicy) {
  return {
    featureDailyCalls: p.featureDailyCalls,
    globalDailyTokenCap: p.globalDailyTokenCap,
    assistantDailyMessages: p.assistantDailyMessages,
    assistantRetentionDays: p.assistantRetentionDays,
    assistantTone: p.assistantTone,
    updatedAt: p.updatedAt ? p.updatedAt.toISOString() : null,
  };
}

/** Routes under `/api/ai-providers/policy`; mounted by `./ai-ops` before `aiProvidersApi`. */
export const aiPolicyApi = new Elysia({ prefix: '/ai-providers/policy' })
  .get('/', async ({ request }) => {
    await requireRole(request, ROLES.SUPER_ADMIN);
    return {
      policy: toDto(await getAiPolicy()),
      features: LIMITABLE_FEATURES,
      roles: POLICY_ROLES,
    };
  })
  .put(
    '/',
    async ({ request, body }) => {
      const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
      const parsed = parsePolicyBody(body);
      if (!parsed.ok) return status(400, { error: parsed.error, code: 'INVALID_POLICY' });
      const current = await getAiPolicy();
      const patch = parsed.patch;
      const saved = await updateAiPolicy(
        {
          ...patch,
          ...(patch.featureDailyCalls && {
            featureDailyCalls: { ...current.featureDailyCalls, ...patch.featureDailyCalls },
          }),
          ...(patch.assistantDailyMessages && {
            assistantDailyMessages: {
              ...current.assistantDailyMessages,
              ...patch.assistantDailyMessages,
            },
          }),
        },
        user.id,
      );
      void audit({
        actor: user,
        headers: request.headers,
        action: AUDIT_ACTIONS.AI_POLICY_UPDATE,
        targetType: 'ai_provider',
        targetId: 'policy',
        summary: 'Batas pemakaian AI diubah',
        // Field names only: the tone text is free-form and stays out of the audit trail.
        meta: { fields: Object.keys(patch) },
      });
      return { policy: toDto(saved) };
    },
    { body: t.Unknown() },
  );
