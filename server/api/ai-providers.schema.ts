/** Request bodies and param validation of the AI provider settings API. */
import { type TSchema, t } from 'elysia';
import { MAX_AI_MAX_TOKENS, MAX_AUDIO_TIMEOUT_MS } from '../ai/ai.config';
import { AI_ADAPTERS, AI_FEATURES, AI_PRESETS, AI_SLOT_ROLES } from '../ai/ai.features';
import { AI_AUTH_HEADERS } from '../ai/ai.key-policy';

// Same literal-union helper as app-tasks.schema.ts (cast keeps the literal type a mapped `t.Union` loses).
const literals = <const T extends string>(values: readonly T[]) =>
  t.Union(values.map((v) => t.Literal(v))) as unknown as TSchema & { static: T };

export const FeatureParams = t.Object({ feature: literals(AI_FEATURES) });

const BASE_FIELDS = {
  preset: literals(AI_PRESETS),
  adapter: literals(AI_ADAPTERS),
  baseUrl: t.String({ minLength: 1, maxLength: 500 }),
  model: t.String({ minLength: 1, maxLength: 200 }),
  authHeader: t.Optional(t.Nullable(literals(AI_AUTH_HEADERS))),
  systemInUser: t.Optional(t.Boolean()),
  apiKey: t.Optional(t.String({ maxLength: 500 })),
  timeoutMs: t.Optional(t.Nullable(t.Integer({ minimum: 1000, maximum: MAX_AUDIO_TIMEOUT_MS }))),
  maxTokens: t.Optional(t.Nullable(t.Integer({ minimum: 1, maximum: MAX_AI_MAX_TOKENS }))),
};

export const SlotBody = t.Object({
  ...BASE_FIELDS,
  clearKey: t.Optional(t.Boolean()),
  enabled: t.Boolean(),
});

/** The unsaved form sent to the test endpoint; every field is optional (falls back to the saved slot). */
export const TestBody = t.Optional(
  t.Object({
    preset: t.Optional(BASE_FIELDS.preset),
    adapter: t.Optional(BASE_FIELDS.adapter),
    baseUrl: t.Optional(BASE_FIELDS.baseUrl),
    model: t.Optional(BASE_FIELDS.model),
    authHeader: BASE_FIELDS.authHeader,
    systemInUser: BASE_FIELDS.systemInUser,
    apiKey: BASE_FIELDS.apiKey,
    timeoutMs: BASE_FIELDS.timeoutMs,
    maxTokens: BASE_FIELDS.maxTokens,
  }),
);

/** `?role=primary|backup`; omitted means the primary slot. */
export const RoleQuery = t.Object({ role: t.Optional(literals(AI_SLOT_ROLES)) });

/** Keyset pagination of the failover list: opaque cursor and a page size (default 20, max 100). */
export const FailoverQuery = t.Object({
  cursor: t.Optional(t.String({ maxLength: 200 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
});
