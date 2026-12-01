import { describe, expect, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import { db } from '../../server/db';

// Migration 0039: the audio note source needs consent, and the slot CHECKs accept the transcription
// feature, adapter and preset. Every write runs in a transaction that is always rolled back.
const PG_CHECK_VIOLATION = '23514';
const DELETE_RAW_AFTER = '2026-12-02T02:00:00.000Z'; // test-only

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

const insertSource = (kind: string, consentAt: string) =>
  `INSERT INTO event_note_source (id, kind, mime, byte_size, delete_raw_after, duration_seconds, language, consent_confirmed_at)
   VALUES (gen_random_uuid()::text, '${kind}', 'audio/mpeg', 10, '${DELETE_RAW_AFTER}', 51, 'id', ${consentAt})`;

describe('migration 0039 audio note source', () => {
  test('the CHECK rejects an audio row without consent and accepts one with it', async () => {
    await inRollback(async (tx) => {
      expect(await failureCode(tx, insertSource('audio', 'NULL'))).toBe(PG_CHECK_VIOLATION);
      expect(await failureCode(tx, insertSource('audio', 'now()'))).toBeUndefined();
    });
  });

  test('a photo row needs no consent, and an unknown kind is still refused', async () => {
    await inRollback(async (tx) => {
      expect(await failureCode(tx, insertSource('photo', 'NULL'))).toBeUndefined();
      expect(await failureCode(tx, insertSource('video', 'now()'))).toBe(PG_CHECK_VIOLATION);
    });
  });

  test('the slot CHECKs accept meeting_audio, openai_transcription and groq', async () => {
    await inRollback(async (tx) => {
      const slot = (feature: string, adapter: string, preset: string) =>
        `INSERT INTO ai_provider_slot (id, feature, adapter, preset, base_url, model)
         VALUES (gen_random_uuid()::text, '${feature}', '${adapter}', '${preset}', 'https://x.test', 'm')`;
      expect(
        await failureCode(tx, slot('meeting_audio', 'openai_transcription', 'groq')),
      ).toBeUndefined();
      expect(await failureCode(tx, slot('meeting_video', 'openai_chat', 'custom'))).toBe(
        PG_CHECK_VIOLATION,
      );
    });
  });

  test('the ledger and price tables have the audio columns', async () => {
    const found = [
      ...(await db.execute(sql`
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name IN ('audio_seconds', 'usd_per_audio_minute')`)),
    ] as Array<{ table_name: string; column_name: string }>;
    const names = found.map((r) => `${r.table_name}.${r.column_name}`).sort();
    expect(names).toEqual(['ai_model_price.usd_per_audio_minute', 'ai_usage_event.audio_seconds']);
  });
});
