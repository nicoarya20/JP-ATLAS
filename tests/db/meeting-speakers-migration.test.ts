import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '../../server/db';
import { downStatements } from '../support/rollback-statements';

// Migration 0043: speaker separation columns on event_note_source, the `recording` status and the
// live chunk table. Every write runs in a transaction that is always rolled back.
const PG_CHECK_VIOLATION = '23514';
const PG_UNIQUE_VIOLATION = '23505';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}

function sqlState(e: unknown): string | undefined {
  const err = e as { code?: string; cause?: { code?: string } };
  return err.cause?.code ?? err.code;
}

/** SQLSTATE of a statement run in a savepoint (undefined when it succeeds). */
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

async function inRollback(fn: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
}

const sourceSql = (id: string, status = 'pending') =>
  `INSERT INTO event_note_source (id, kind, status, mime, byte_size, delete_raw_after, consent_confirmed_at)
   VALUES ('${id}', 'audio', '${status}', 'audio/webm', 0, now(), now())`; // test-only
const chunkSql = (sourceId: string, kind: string, seq: number) =>
  `INSERT INTO event_note_live_chunk (id, source_id, kind, seq, byte_size)
   VALUES (gen_random_uuid()::text, '${sourceId}', '${kind}', ${seq}, 10)`; // test-only

describe('migration 0043 meeting speakers + live recording', () => {
  test('a new recording row defaults to origin upload, no speakers and empty names', async () => {
    await inRollback(async (tx) => {
      const id = crypto.randomUUID();
      await tx.execute(sql.raw(sourceSql(id)));
      const [row] = [
        ...(await tx.execute(
          sql`SELECT origin, speakers_status, utterances, speaker_count, speaker_names
              FROM event_note_source WHERE id = ${id}`,
        )),
      ] as Array<Record<string, unknown>>;
      expect(row).toEqual({
        origin: 'upload',
        speakers_status: null,
        utterances: null,
        speaker_count: null,
        speaker_names: {},
      });
    });
  });

  test('the status CHECK accepts recording; origin and speakers_status refuse wild values', async () => {
    await inRollback(async (tx) => {
      expect(await failureCode(tx, sourceSql(crypto.randomUUID(), 'recording'))).toBeUndefined();
      const id = crypto.randomUUID();
      await tx.execute(sql.raw(sourceSql(id)));
      const set = (col: string, v: string) =>
        `UPDATE event_note_source SET ${col} = '${v}' WHERE id = '${id}'`;
      expect(await failureCode(tx, set('origin', 'live'))).toBeUndefined();
      expect(await failureCode(tx, set('origin', 'stream'))).toBe(PG_CHECK_VIOLATION);
      expect(await failureCode(tx, set('speakers_status', 'done'))).toBeUndefined();
      expect(await failureCode(tx, set('speakers_status', 'stale'))).toBe(PG_CHECK_VIOLATION);
    });
  });

  test('a chunk position is unique per recording and kind, and seq cannot be negative', async () => {
    await inRollback(async (tx) => {
      const id = crypto.randomUUID();
      await tx.execute(sql.raw(sourceSql(id, 'recording')));
      expect(await failureCode(tx, chunkSql(id, 'piece', 0))).toBeUndefined();
      expect(await failureCode(tx, chunkSql(id, 'part', 0))).toBeUndefined();
      expect(await failureCode(tx, chunkSql(id, 'piece', 0))).toBe(PG_UNIQUE_VIOLATION);
      expect(await failureCode(tx, chunkSql(id, 'piece', -1))).toBe(PG_CHECK_VIOLATION);
    });
  });

  test('deleting the recording deletes its chunks', async () => {
    await inRollback(async (tx) => {
      const id = crypto.randomUUID();
      await tx.execute(sql.raw(sourceSql(id, 'recording')));
      await tx.execute(sql.raw(chunkSql(id, 'piece', 0)));
      await tx.execute(sql`DELETE FROM event_note_source WHERE id = ${id}`);
      const [r] = [
        ...(await tx.execute(
          sql`SELECT count(*)::int AS n FROM event_note_live_chunk WHERE source_id = ${id}`,
        )),
      ] as Array<{ n: number }>;
      expect(r.n).toBe(0);
    });
  });

  test('the rollback marks a live recording failed, is re-runnable, and 0043 re-applies', async () => {
    const up = readFileSync(
      path.join(import.meta.dir, '../../server/db/migrations/0043_meeting_speakers_live.sql'),
      'utf8',
    ).split('--> statement-breakpoint');
    const columnCount = async (tx: Tx) => {
      const [r] = [
        ...(await tx.execute(
          sql`SELECT count(*)::int AS n FROM information_schema.columns
              WHERE table_name = 'event_note_source' AND column_name IN ('origin', 'speaker_names')`,
        )),
      ] as Array<{ n: number }>;
      return r.n;
    };
    await inRollback(async (tx) => {
      await tx.execute(sql.raw('SET LOCAL client_min_messages = warning'));
      const id = crypto.randomUUID();
      await tx.execute(sql.raw(sourceSql(id, 'recording')));
      const down = downStatements('0043_meeting_speakers_live');
      for (const stmt of [...down, ...down]) await tx.execute(sql.raw(stmt));
      expect(await columnCount(tx)).toBe(0);
      const [row] = [
        ...(await tx.execute(sql`SELECT status FROM event_note_source WHERE id = ${id}`)),
      ] as Array<{ status: string }>;
      expect(row.status).toBe('failed');
      expect(await failureCode(tx, sourceSql(crypto.randomUUID(), 'recording'))).toBe(
        PG_CHECK_VIOLATION,
      );
      for (const stmt of up) await tx.execute(sql.raw(stmt));
      expect(await columnCount(tx)).toBe(2);
    });
  });
});
