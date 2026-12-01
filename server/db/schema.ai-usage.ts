/**
 * AI usage ledger, prices, policy and turns (migration 0035) plus failover events (0036). One
 * `ai_usage_event` row per provider attempt, written fire-and-forget after the call; it holds counts
 * and timings only, never the prompt or the answer. Daily quotas count these rows (and `ai_turn` for the assistant) in the team time zone.
 */
import { sql } from 'drizzle-orm';
import { bigint, check, index, integer, jsonb, numeric, pgTable, text } from 'drizzle-orm/pg-core';
import { AI_ADAPTERS, AI_FEATURES } from '../ai/ai.features';
import { aiProviderSlot } from './schema.ai';
import { user } from './schema.auth';
import { createdAt, oneOf, pk, updatedAt } from './schema.columns';

/** Where the settings of one attempt came from: a slot role, or the `SIMPLE_PM_AI*` env fallback. */
export const AI_USAGE_SLOT_ROLES = ['primary', 'backup', 'env'] as const;
/** What issued the call: a product feature, a provider test, or the assistant. */
export const AI_USAGE_SOURCES = ['feature', 'test', 'assistant'] as const;
/** Outcome of one attempt. */
export const AI_USAGE_STATUSES = ['ok', 'error', 'aborted'] as const;
/** Lifecycle of one admitted assistant turn. */
export const AI_TURN_STATUSES = ['admitted', 'ok', 'error'] as const;

/** Default daily assistant messages per role (owner decision D, see docs/plans/ai-phase-bcd.md). */
export const AI_ASSISTANT_DAILY_DEFAULT = {
  member: 30,
  project_manager: 60,
  admin: 100,
  'super-admin': 100,
} as const;

/** One provider attempt: who, which slot and model, how long, how many tokens, what it cost. */
export const aiUsageEvent = pgTable(
  'ai_usage_event',
  {
    id: pk(),
    createdAt: createdAt(),
    feature: text('feature', { enum: AI_FEATURES }).notNull(),
    // SET NULL: deleting a slot keeps its history; adapter + model below still say what ran.
    slotId: text('slot_id').references(() => aiProviderSlot.id, { onDelete: 'set null' }),
    slotRole: text('slot_role', { enum: AI_USAGE_SLOT_ROLES }).notNull(),
    adapter: text('adapter', { enum: AI_ADAPTERS }).notNull(),
    model: text('model').notNull(),
    source: text('source', { enum: AI_USAGE_SOURCES }).notNull(),
    // SET NULL: totals survive a removed account.
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    turnId: text('turn_id'),
    /** 1 = the user's request; 2 or more = a failover attempt of the same request. */
    attempt: integer('attempt').notNull().default(1),
    status: text('status', { enum: AI_USAGE_STATUSES }).notNull(),
    failureKind: text('failure_kind'),
    httpStatus: integer('http_status'),
    latencyMs: integer('latency_ms').notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    /** Price snapshot at write time; null when the model has no price or the provider sent no usage. */
    costUsd: numeric('cost_usd', { precision: 12, scale: 6 }),
    /** Billed audio length of a transcription attempt (migration 0039); null for token-priced calls. */
    audioSeconds: integer('audio_seconds'),
  },
  (t) => [
    index('ai_usage_event_created_at_idx').on(t.createdAt),
    index('ai_usage_event_feature_created_at_idx').on(t.feature, t.createdAt),
    index('ai_usage_event_user_feature_created_at_idx').on(t.userId, t.feature, t.createdAt),
    index('ai_usage_event_error_created_at_idx').on(t.createdAt).where(sql`${t.status} = 'error'`),
    oneOf(t.slotRole, AI_USAGE_SLOT_ROLES),
    oneOf(t.source, AI_USAGE_SOURCES),
    oneOf(t.status, AI_USAGE_STATUSES),
  ],
);

/** USD price per million tokens for one model name, as the super-admin entered it. */
export const aiModelPrice = pgTable('ai_model_price', {
  id: pk(),
  model: text('model').notNull().unique('ai_model_price_model_key'),
  inputUsdPerMtok: numeric('input_usd_per_mtok', { precision: 12, scale: 4 }).notNull(),
  outputUsdPerMtok: numeric('output_usd_per_mtok', { precision: 12, scale: 4 }).notNull(),
  /** Per-minute price of a speech-to-text model (migration 0039); null for token-priced models. */
  usdPerAudioMinute: numeric('usd_per_audio_minute', { precision: 12, scale: 6 }),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** The single AI policy row (id `singleton`): daily limits, token cap, assistant retention and tone. */
export const aiPolicy = pgTable(
  'ai_policy',
  {
    id: text('id').primaryKey().default('singleton'),
    /** `{ feature: n | null }`; null or a missing feature = no daily limit. */
    featureDailyCalls: jsonb('feature_daily_calls').$type<Partial<Record<string, number | null>>>(),
    /** Team-wide daily token ceiling; null = off. */
    globalDailyTokenCap: bigint('global_daily_token_cap', { mode: 'number' }),
    assistantDailyMessages: jsonb('assistant_daily_messages')
      .$type<Record<string, number>>()
      .notNull()
      .default(AI_ASSISTANT_DAILY_DEFAULT),
    assistantRetentionDays: integer('assistant_retention_days').notNull().default(30),
    assistantTone: text('assistant_tone'),
    updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (t) => [check('ai_policy_singleton_check', sql`${t.id} = 'singleton'`)],
);

/** One admitted assistant turn; counted for the daily message limit, never deleted by retention. */
export const aiTurn = pgTable(
  'ai_turn',
  {
    id: pk(),
    // CASCADE: the turns are the user's own quota trail.
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    feature: text('feature', { enum: AI_FEATURES }).notNull(),
    conversationId: text('conversation_id'),
    status: text('status', { enum: AI_TURN_STATUSES }).notNull().default('admitted'),
    createdAt: createdAt(),
  },
  (t) => [
    index('ai_turn_user_feature_created_at_idx').on(t.userId, t.feature, t.createdAt),
    oneOf(t.status, AI_TURN_STATUSES),
  ],
);

export type AiUsageEvent = typeof aiUsageEvent.$inferSelect;
export type AiModelPrice = typeof aiModelPrice.$inferSelect;
export type AiPolicy = typeof aiPolicy.$inferSelect;
export type AiTurn = typeof aiTurn.$inferSelect;

/** Outcome of one failover: the next candidate answered, or every candidate failed. */
export const AI_FAILOVER_OUTCOMES = ['recovered', 'exhausted'] as const;

/** One switch from a failing slot to the next candidate (migration 0036). */
export const aiFailoverEvent = pgTable(
  'ai_failover_event',
  {
    id: pk(),
    createdAt: createdAt(),
    feature: text('feature', { enum: AI_FEATURES }).notNull(),
    turnId: text('turn_id'),
    // SET NULL: deleting a slot keeps the failover history readable.
    fromSlotId: text('from_slot_id').references(() => aiProviderSlot.id, { onDelete: 'set null' }),
    toSlotId: text('to_slot_id').references(() => aiProviderSlot.id, { onDelete: 'set null' }),
    failureKind: text('failure_kind').notNull(),
    httpStatus: integer('http_status'),
    outcome: text('outcome', { enum: AI_FAILOVER_OUTCOMES }).notNull(),
  },
  (t) => [
    index('ai_failover_event_created_at_idx').on(t.createdAt),
    oneOf(t.outcome, AI_FAILOVER_OUTCOMES),
  ],
);

export type AiFailoverEvent = typeof aiFailoverEvent.$inferSelect;
