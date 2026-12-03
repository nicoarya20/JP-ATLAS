import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '../../server/db';
import { downStatements } from '../support/rollback-statements';

// Migration 0045: ai_provider_slot.system_in_user (compatibility mode). Writes run in a transaction
// that is always rolled back, so the shared test DB is never changed.
class Rollback extends Error {}
const TAG = '0045_ai_slot_system_in_user';
const MIGRATION = path.join(import.meta.dir, `../../server/db/migrations/${TAG}.sql`);
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await db
    .transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
}

describe('migration 0045 ai slot system_in_user', () => {
  test('the column is a NOT NULL boolean that defaults to false', async () => {
    const [col] = [
      ...(await db.execute(sql`SELECT data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_name = 'ai_provider_slot' AND column_name = 'system_in_user'`)),
    ] as Array<{ data_type: string; is_nullable: string; column_default: string }>;
    expect(col).toEqual({ data_type: 'boolean', is_nullable: 'NO', column_default: 'false' });
  });

  test('a slot inserted without the field is off', async () => {
    await inRollback(async (tx) => {
      const id = crypto.randomUUID();
      await tx.execute(sql`INSERT INTO ai_provider_slot (id, feature, role, adapter, preset, base_url, model)
        VALUES (${id}, 'default', 'backup', 'openai_chat', 'openai', 'https://x.test', 'm')`); // test-only
      const [row] = [
        ...(await tx.execute(sql`SELECT system_in_user FROM ai_provider_slot WHERE id = ${id}`)),
      ] as Array<{ system_in_user: boolean }>;
      expect(row?.system_in_user).toBe(false);
    });
  });

  test('the migration is guarded and explains why', () => {
    const text = readFileSync(MIGRATION, 'utf8');
    expect(text.startsWith('-- Why:')).toBe(true);
    expect(text).toContain('ADD COLUMN IF NOT EXISTS "system_in_user"');
  });

  test('the rollback drops the column idempotently', async () => {
    const down = downStatements(TAG);
    expect(down).toEqual(['ALTER TABLE "ai_provider_slot" DROP COLUMN IF EXISTS "system_in_user"']);
    await inRollback(async (tx) => {
      for (const _ of [1, 2]) for (const stmt of down) await tx.execute(sql.raw(stmt));
      const cols = [
        ...(await tx.execute(sql`SELECT 1 FROM information_schema.columns
          WHERE table_name = 'ai_provider_slot' AND column_name = 'system_in_user'`)),
      ];
      expect(cols).toHaveLength(0);
    });
  });
});
