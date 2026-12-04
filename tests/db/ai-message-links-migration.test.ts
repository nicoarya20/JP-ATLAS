import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '../../server/db';
import { downStatements } from '../support/rollback-statements';

// Migration 0046: ai_message.links (the links an assistant answer mentions). Writes run in a transaction
// that is always rolled back, so the shared test DB is never changed.
class Rollback extends Error {}
const TAG = '0046_ai_message_links';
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

const hasColumn = async (tx: Tx) =>
  [
    ...(await tx.execute(sql`SELECT 1 FROM information_schema.columns
      WHERE table_name = 'ai_message' AND column_name = 'links'`)),
  ].length === 1;

describe('migration 0046 ai message links', () => {
  test('the column is a nullable jsonb, so older messages simply have no links', async () => {
    const [col] = [
      ...(await db.execute(sql`SELECT data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_name = 'ai_message' AND column_name = 'links'`)),
    ] as Array<{ data_type: string; is_nullable: string; column_default: string | null }>;
    expect(col).toEqual({ data_type: 'jsonb', is_nullable: 'YES', column_default: null });
  });

  test('the migration is guarded and explains why', () => {
    const text = readFileSync(MIGRATION, 'utf8');
    expect(text.startsWith('-- Why:')).toBe(true);
    expect(text).toContain('ADD COLUMN IF NOT EXISTS "links"');
  });

  test('the rollback drops the column idempotently and the migration restores it', async () => {
    const down = downStatements(TAG);
    expect(down).toEqual(['ALTER TABLE "ai_message" DROP COLUMN IF EXISTS "links"']);
    await inRollback(async (tx) => {
      for (const _ of [1, 2]) for (const stmt of down) await tx.execute(sql.raw(stmt));
      expect(await hasColumn(tx)).toBe(false);
      const up = readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => !l.startsWith('--'))
        .join('\n');
      for (const _ of [1, 2]) await tx.execute(sql.raw(up));
      expect(await hasColumn(tx)).toBe(true);
    });
  });
});
