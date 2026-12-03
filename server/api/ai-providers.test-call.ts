/** POST /api/ai-providers/:feature/test: a live ping of the saved or the unsaved provider settings. */
import { Elysia, status } from 'elysia';
import { allowPrivateUrls, checkBaseUrl } from '../ai/ai.base-url';
import { clearBreaker } from '../ai/ai.breaker';
import { DEFAULT_AI_MAX_TOKENS, DEFAULT_AI_TIMEOUT_MS } from '../ai/ai.config';
import { decryptKey } from '../ai/ai.crypto';
import { AI_FEATURE_LABEL, type AiFeature } from '../ai/ai.features';
import {
  authHeaderFor,
  isKeylessAllowed,
  KEY_REQUIRED_MESSAGE,
  sameOrigin,
} from '../ai/ai.key-policy';
import { checkTestRate, runProviderTest } from '../ai/ai.provider-test';
import { getSlot, recordTest } from '../ai/ai.slots.repo';
import { AUDIT_ACTIONS, audit } from '../audit';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';
import { hostOf } from './ai-providers';
import { FeatureParams, RoleQuery, TestBody } from './ai-providers.schema';

export const aiProvidersTestApi = new Elysia({ prefix: '/ai-providers' }).post(
  '/:feature/test',
  async ({ request, params, query, body }) => {
    const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
    const feature: AiFeature = params.feature;
    const rate = checkTestRate(user.id);
    if (rate.limited) {
      return status(429, {
        error: `Terlalu sering menguji koneksi. Coba lagi dalam ${Math.ceil(rate.retryAfterMs / 1000)} detik.`,
        code: 'AI_TEST_RATE_LIMITED',
      });
    }
    const role = query.role ?? 'primary';
    const saved = await getSlot(feature, role);
    const form = body ?? {};
    const baseUrl = (form.baseUrl ?? saved?.baseUrl ?? '').trim();
    const model = (form.model ?? saved?.model ?? '').trim();
    const adapter = form.adapter ?? saved?.adapter;
    const preset = form.preset ?? saved?.preset;
    if (!baseUrl || !model || !adapter || !preset) {
      return status(422, {
        error: 'Isi alamat, model, dan adapter dulu sebelum menguji.',
        code: 'AI_TEST_INCOMPLETE',
      });
    }
    const check = await checkBaseUrl(baseUrl, { allowPrivate: allowPrivateUrls() });
    if (!check.ok) return status(422, { error: check.reason, code: check.code });

    const typed = form.apiKey?.trim();
    // The saved key is only reused for the saved origin; it is never sent to another host.
    const reuseSaved = saved !== null && sameOrigin(saved.baseUrl, baseUrl);
    if (saved && !reuseSaved && !typed && !isKeylessAllowed(preset, adapter)) {
      return status(422, { error: KEY_REQUIRED_MESSAGE, code: 'AI_KEY_REQUIRED' });
    }
    const credential = typed || (saved && reuseSaved ? ((await decryptKey(saved)) ?? '') : '');
    const result =
      credential || isKeylessAllowed(preset, adapter)
        ? await runProviderTest(
            {
              adapter,
              provider: preset === 'openrouter' ? 'openrouter' : 'anthropic',
              keyRecognized: true,
              auth: authHeaderFor({
                adapter,
                preset,
                authHeader: form.authHeader === undefined ? saved?.authHeader : form.authHeader,
              }),
              apiKey: credential,
              baseUrl: baseUrl.replace(/\/+$/, ''),
              model,
              timeoutMs: form.timeoutMs ?? saved?.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS,
              maxTokens: form.maxTokens ?? saved?.maxTokens ?? DEFAULT_AI_MAX_TOKENS,
              systemInUser: form.systemInUser ?? saved?.systemInUser ?? false,
            },
            feature,
            user.id,
          )
        : { ok: false, latencyMs: 0, reason: 'Key belum diisi atau tidak bisa dibuka' };

    // A test that differs from the saved slot (another URL, model, adapter or a typed key) is not recorded on it.
    const sameAsSaved =
      saved !== null &&
      !typed &&
      baseUrl === saved.baseUrl &&
      model === saved.model &&
      adapter === saved.adapter &&
      (form.systemInUser ?? saved.systemInUser) === saved.systemInUser;
    if (saved && sameAsSaved) {
      await recordTest(saved.id, { ok: result.ok, reason: result.reason ?? null });
      if (result.ok) clearBreaker(saved.id);
    }
    void audit({
      actor: user,
      headers: request.headers,
      action: AUDIT_ACTIONS.AI_PROVIDER_TEST,
      targetType: 'ai_provider',
      targetId: feature,
      summary: `Uji koneksi "${AI_FEATURE_LABEL[feature]}": ${result.ok ? 'berhasil' : 'gagal'}`,
      meta: {
        feature,
        role,
        adapter,
        host: hostOf(baseUrl),
        model,
        keyChanged: false,
        ok: result.ok,
      },
    });
    return result;
  },
  { params: FeatureParams, query: RoleQuery, body: TestBody },
);
