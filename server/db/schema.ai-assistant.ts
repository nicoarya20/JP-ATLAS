/**
 * Assistant conversations and messages (migration 0037). Each user sees only their own; retention
 * deletes conversations by `last_message_at` after `ai_policy.assistant_retention_days`.
 */
import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { AssistantLink } from '../assistant/assistant.dto';
import { user } from './schema.auth';
import { createdAt, oneOf, pk } from './schema.columns';

/** Who wrote a message. */
export const AI_MESSAGE_ROLES = ['user', 'assistant'] as const;
/** How a message ended: complete, failed, or stopped by the user. */
export const AI_MESSAGE_STATUSES = ['ok', 'error', 'aborted'] as const;

/** One assistant conversation owned by one user. */
export const aiConversation = pgTable(
  'ai_conversation',
  {
    id: pk(),
    // CASCADE: a conversation is private to its user and goes with the account.
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    createdAt: createdAt(),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_conversation_user_last_message_idx').on(t.userId, t.lastMessageAt.desc())],
);

/** One message in a conversation; `tools` lists tool names (plus the planner args as JSON), never their results. */
export const aiMessage = pgTable(
  'ai_message',
  {
    id: pk(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => aiConversation.id, { onDelete: 'cascade' }),
    role: text('role', { enum: AI_MESSAGE_ROLES }).notNull(),
    content: text('content').notNull(),
    status: text('status', { enum: AI_MESSAGE_STATUSES }).notNull().default('ok'),
    tools: jsonb('tools').$type<string[]>(),
    /** Links the answer mentions (task/project routes), kept so a reloaded conversation shows them. */
    links: jsonb('links').$type<AssistantLink[]>(),
    createdAt: createdAt(),
  },
  (t) => [
    index('ai_message_conversation_created_at_idx').on(t.conversationId, t.createdAt),
    oneOf(t.role, AI_MESSAGE_ROLES),
    oneOf(t.status, AI_MESSAGE_STATUSES),
  ],
);

export type AiConversation = typeof aiConversation.$inferSelect;
export type AiMessage = typeof aiMessage.$inferSelect;
