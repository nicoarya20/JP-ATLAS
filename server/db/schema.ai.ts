/**
 * AI provider slots (ai_provider_slot), migration 0033; 0037 widens the feature CHECK with `assistant`, 0042 with `meeting_speakers` (adapter `assemblyai_transcription`, preset `assemblyai`). Provider, model and key live in the DB so a
 * super-admin can change them without a restart; the `SIMPLE_PM_AI*` env vars stay as the fallback.
 * The key is stored AES-GCM encrypted (see `server/ai/ai.crypto.ts`); this table never holds plaintext.
 */
import { boolean, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { AI_ADAPTERS, AI_FEATURES, AI_PRESETS, AI_SLOT_ROLES } from '../ai/ai.features';
import { AI_AUTH_HEADERS } from '../ai/ai.key-policy';
import { user } from './schema.auth';
import { createdAt, oneOf, updatedAt } from './schema.columns';

/** One provider configuration per (feature, role). */
export const aiProviderSlot = pgTable(
  'ai_provider_slot',
  {
    // Generated in app code BEFORE encryption: the id is part of the key's AAD.
    id: text('id').primaryKey(),
    feature: text('feature', { enum: AI_FEATURES }).notNull(),
    role: text('role', { enum: AI_SLOT_ROLES }).notNull().default('primary'),
    adapter: text('adapter', { enum: AI_ADAPTERS }).notNull(),
    preset: text('preset', { enum: AI_PRESETS }).notNull(),
    baseUrl: text('base_url').notNull(),
    model: text('model').notNull(),
    keyCiphertext: text('key_ciphertext'),
    keyIv: text('key_iv'),
    keyVersion: integer('key_version').notNull().default(1),
    keyLast4: text('key_last4'),
    // Null = automatic (see authHeaderFor); migration 0034.
    authHeader: text('auth_header', { enum: AI_AUTH_HEADERS }),
    timeoutMs: integer('timeout_ms'),
    maxTokens: integer('max_tokens'),
    // Migration 0045: send the system prompt inside the first user message (proxies that drop `system`).
    systemInUser: boolean('system_in_user').notNull().default(false),
    enabled: boolean('enabled').notNull().default(true),
    lastTestedAt: timestamp('last_tested_at', { withTimezone: true }),
    lastTestOk: boolean('last_test_ok'),
    lastTestReason: text('last_test_reason'),
    updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('ai_provider_slot_feature_role_key').on(t.feature, t.role),
    oneOf(t.feature, AI_FEATURES),
    oneOf(t.role, AI_SLOT_ROLES),
    oneOf(t.adapter, AI_ADAPTERS),
    oneOf(t.preset, AI_PRESETS),
    oneOf(t.authHeader, AI_AUTH_HEADERS),
  ],
);

export type AiProviderSlot = typeof aiProviderSlot.$inferSelect;
