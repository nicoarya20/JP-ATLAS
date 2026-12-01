import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '../../server/db';

// Migrations 0035-0037 (AI phases B-D, F0): the ledger, failover and assistant tables exist, the slot
// feature CHECK accepts `assistant`, and ai_policy is a seeded singleton. Writes happen inside a
// transaction that is always rolled back, so the shared test DB is never changed.

const AI_TABLES = [
  'ai_conversation',
  'ai_failover_event',
  'ai_message',
  'ai_model_price',
  'ai_policy',
  'ai_turn',
  'ai_usage_event',
];
const PG_CHECK_VIOLATION = '23514';
const ROLLBACK_DIR = path.join(import.meta.dir, '../../server/db/rollback');

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}

async function rows<T>(text: string, tx: Pick<Tx, 'execute'> = db): Promise<T[]> {
  return [...(await tx.execute(sql.raw(text)))] as T[];
}

/** SQLSTATE of a failed query; drizzle wraps the driver error in `cause`. */
function sqlState(e: unknown): string | undefined {
  const err = e as { code?: string; cause?: { code?: string } };
  return err.cause?.code ?? err.code;
}

/** Runs `text` in a savepoint and returns its SQLSTATE (undefined when it succeeds). */
async function failureCode(tx: Tx, text: string): Promise<string | undefined> {
  try {
    await tx.transaction(async (sp) => {
      await sp.execute(sql.raw(text));
    });
    return undefined;
  } catch (e) {
    return sqlState(e);
  }
}

/** Runs `fn` in a transaction that is always rolled back. */
async function inRollback(fn: (tx: Tx) => Promise<void>): Promise<void> {
  await db
    .transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
}

const slotInsert = (id: string, feature: string) =>
  `INSERT INTO ai_provider_slot (id, feature, adapter, preset, base_url, model)
   VALUES ('${id}', '${feature}', 'openai_chat', 'custom', 'https://example.test', 'm')`;

describe('AI migrations 0035-0037', () => {
  test('every new AI table exists', async () => {
    const found = await rows<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY(ARRAY['${AI_TABLES.join("','")}'])
       ORDER BY table_name`,
    );
    expect(found.map((r) => r.table_name)).toEqual(AI_TABLES);
  });

  test('every timestamp column of the new tables is timestamptz', async () => {
    const plain = await rows<{ c: string }>(
      `SELECT table_name || '.' || column_name AS c FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ANY(ARRAY['${AI_TABLES.join("','")}'])
         AND data_type = 'timestamp without time zone'`,
    );
    expect(plain).toEqual([]);
  });

  test('the slot feature CHECK accepts assistant and still rejects unknown features', async () => {
    await inRollback(async (tx) => {
      expect(await failureCode(tx, slotInsert('f0-test-assistant', 'assistant'))).toBeUndefined();
      expect(await failureCode(tx, slotInsert('f0-test-bogus', 'bogus'))).toBe(PG_CHECK_VIOLATION);
    });
  });

  test('ai_policy has exactly one seeded singleton row with the default assistant limits', async () => {
    const policy = await rows<{
      id: string;
      assistant_daily_messages: Record<string, number>;
      assistant_retention_days: number;
      global_daily_token_cap: string | null;
    }>('SELECT * FROM ai_policy');
    expect(policy).toHaveLength(1);
    expect(policy[0]).toMatchObject({
      id: 'singleton',
      assistant_retention_days: 30,
      global_daily_token_cap: null,
      assistant_daily_messages: {
        member: 30,
        project_manager: 60,
        admin: 100,
        'super-admin': 100,
      },
    });
  });

  test('ai_policy refuses a second row', async () => {
    await inRollback(async (tx) => {
      expect(await failureCode(tx, `INSERT INTO ai_policy (id) VALUES ('other')`)).toBe(
        PG_CHECK_VIOLATION,
      );
    });
  });

  test('ledger CHECKs reject an unknown source and status', async () => {
    await inRollback(async (tx) => {
      const insert = (source: string, status: string) =>
        `INSERT INTO ai_usage_event (id, feature, slot_role, adapter, model, source, status, latency_ms)
         VALUES (gen_random_uuid()::text, 'assistant', 'env', 'openai_chat', 'm', '${source}', '${status}', 1)`;
      expect(await failureCode(tx, insert('assistant', 'ok'))).toBeUndefined();
      expect(await failureCode(tx, insert('chat', 'ok'))).toBe(PG_CHECK_VIOLATION);
      expect(await failureCode(tx, insert('feature', 'maybe'))).toBe(PG_CHECK_VIOLATION);
    });
  });

  test('each migration has an idempotent rollback; 0037 deletes assistant slots before the old CHECK', () => {
    const read = (f: string) => readFileSync(path.join(ROLLBACK_DIR, f), 'utf8');
    for (const f of [
      '0035_ai_usage_ledger.down.sql',
      '0036_ai_failover_event.down.sql',
      '0037_ai_assistant.down.sql',
    ]) {
      const text = read(f);
      expect(text.startsWith('-- Why:')).toBe(true);
      for (const drop of text.match(/^DROP TABLE .*$/gm) ?? []) expect(drop).toContain('IF EXISTS');
    }
    const down37 = read('0037_ai_assistant.down.sql');
    const del = down37.indexOf(`DELETE FROM "ai_provider_slot" WHERE "feature" = 'assistant'`);
    expect(del).toBeGreaterThan(-1);
    expect(del).toBeLessThan(down37.indexOf('ADD CONSTRAINT "ai_provider_slot_feature_check"'));
    expect(down37).not.toContain("'assistant'))");
  });
});
