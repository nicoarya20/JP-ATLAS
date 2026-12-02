import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { db, schema } from '../../server/db';
import { testUser } from '../support/accounts';
import { downStatements } from '../support/rollback-statements';

// Proves migration 0031 (meeting outcomes, Putaran 1): the CHECKs of event_outcome, the widened
// event_note status, the FK behaviour (outcomes go with their event, a source survives it as an
// orphan for the storage sweeper, a deleted task only unlinks its outcome) and the one-outcome-per-task
// key. Every test runs in a transaction that is rolled back, so the shared test DB is unchanged.
const PG_CHECK_VIOLATION = '23514';
const PG_UNIQUE_VIOLATION = '23505';
const STARTS_AT = new Date('2026-11-02T02:00:00.000Z'); // test-only
const ENDS_AT = new Date('2026-11-02T03:00:00.000Z'); // test-only
const DELETE_RAW_AFTER = new Date('2026-12-02T02:00:00.000Z'); // test-only

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}

/** Runs `fn` in a transaction that is always rolled back, so the shared test DB never changes. */
async function inRolledBackTx(fn: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
}

/** Runs `fn` in a savepoint and returns the Postgres error code + constraint it raised. */
async function violation(tx: Tx, fn: (sp: Tx) => Promise<unknown>) {
  try {
    await tx.transaction(async (sp) => {
      await fn(sp);
    });
  } catch (e) {
    const cause = ((e as { cause?: unknown }).cause ?? e) as {
      code?: string;
      constraint_name?: string;
    };
    return { code: cause.code, constraint: cause.constraint_name };
  }
  throw new Error('statement was accepted but should have been rejected');
}

/** An organiser, a project with a task kind and a task, and one event in that project. */
async function seed(tx: Tx) {
  const organiser = testUser();
  await tx.insert(schema.user).values(organiser);
  const [project] = await tx
    .insert(schema.project)
    .values({ name: 'Proyek uji', createdBy: organiser.id }) // test-only
    .returning();
  const [kind] = await tx
    .insert(schema.taskKind)
    .values({ projectId: project.id, name: 'Tugas', baseKind: 'task', position: 0 }) // test-only
    .returning();
  const [task] = await tx
    .insert(schema.task)
    .values({ projectId: project.id, kindId: kind.id, title: 'Tugas uji', createdBy: organiser.id }) // test-only
    .returning();
  const [event] = await tx
    .insert(schema.event)
    .values({
      projectId: project.id,
      title: 'Rapat mingguan', // test-only
      startsAt: STARTS_AT,
      endsAt: ENDS_AT,
      createdBy: organiser.id,
    })
    .returning();
  return { organiser, task, event };
}

const outcome = (eventId: string, over: Partial<typeof schema.eventOutcome.$inferInsert> = {}) => ({
  eventId,
  kind: 'task' as const,
  position: 0,
  text: 'Kirim laporan', // test-only
  ...over,
});

describe('event_outcome constraints', () => {
  test('defaults to draft and rejects an unknown kind or status', async () => {
    await inRolledBackTx(async (tx) => {
      const { event } = await seed(tx);
      const [row] = await tx.insert(schema.eventOutcome).values(outcome(event.id)).returning();
      expect(row.status).toBe('draft');
      const bad = (col: string, v: string) =>
        violation(tx, (sp) =>
          sp.execute(
            sql.raw(`INSERT INTO "event_outcome" ("id","event_id","kind","position","text","status")
              VALUES ('${crypto.randomUUID()}','${event.id}',${col === 'kind' ? `'${v}'` : "'task'"},0,'x',${col === 'status' ? `'${v}'` : "'draft'"})`),
          ),
        );
      expect(await bad('kind', 'note')).toMatchObject({
        code: PG_CHECK_VIOLATION,
        constraint: 'event_outcome_kind_check',
      });
      expect(await bad('status', 'done')).toMatchObject({
        code: PG_CHECK_VIOLATION,
        constraint: 'event_outcome_status_check',
      });
    });
  });

  test('only a task outcome may link a task, and confirmed needs confirmed_at', async () => {
    await inRolledBackTx(async (tx) => {
      const { event, task } = await seed(tx);
      expect(
        await violation(tx, (sp) =>
          sp
            .insert(schema.eventOutcome)
            .values(outcome(event.id, { kind: 'decision', taskId: task.id })),
        ),
      ).toMatchObject({ code: PG_CHECK_VIOLATION, constraint: 'event_outcome_task_kind_check' });
      expect(
        await violation(tx, (sp) =>
          sp.insert(schema.eventOutcome).values(outcome(event.id, { status: 'confirmed' })),
        ),
      ).toMatchObject({ code: PG_CHECK_VIOLATION, constraint: 'event_outcome_confirmed_at_check' });
      await tx
        .insert(schema.eventOutcome)
        .values(
          outcome(event.id, { status: 'confirmed', confirmedAt: STARTS_AT, taskId: task.id }),
        );
    });
  });

  test('one task comes from at most one outcome; many outcomes may have none', async () => {
    await inRolledBackTx(async (tx) => {
      const { event, task } = await seed(tx);
      await tx
        .insert(schema.eventOutcome)
        .values([outcome(event.id), outcome(event.id, { position: 1 })]);
      await tx
        .insert(schema.eventOutcome)
        .values(outcome(event.id, { taskId: task.id, position: 2 }));
      expect(
        await violation(tx, (sp) =>
          sp
            .insert(schema.eventOutcome)
            .values(outcome(event.id, { taskId: task.id, position: 3 })),
        ),
      ).toMatchObject({ code: PG_UNIQUE_VIOLATION, constraint: 'event_outcome_task_id_uidx' });
    });
  });
});

describe('event_outcome / event_note_source foreign keys', () => {
  test('deleting a task only unlinks its outcome', async () => {
    await inRolledBackTx(async (tx) => {
      const { event, task } = await seed(tx);
      const [row] = await tx
        .insert(schema.eventOutcome)
        .values(outcome(event.id, { taskId: task.id }))
        .returning();
      await tx.delete(schema.task).where(eq(schema.task.id, task.id));
      const [after] = await tx
        .select()
        .from(schema.eventOutcome)
        .where(eq(schema.eventOutcome.id, row.id));
      expect(after?.taskId).toBeNull();
    });
  });

  test('purging an event drops its outcomes and orphans its sources for the sweeper', async () => {
    await inRolledBackTx(async (tx) => {
      const { event, organiser } = await seed(tx);
      await tx.insert(schema.eventOutcome).values(outcome(event.id));
      const [source] = await tx
        .insert(schema.eventNoteSource)
        .values({
          eventId: event.id,
          kind: 'photo',
          storageKey: `events/${event.id}/foto.jpg`, // test-only
          mime: 'image/jpeg',
          byteSize: 1024,
          uploadedBy: organiser.id,
          deleteRawAfter: DELETE_RAW_AFTER,
        })
        .returning();
      expect(source.status).toBe('pending');

      await tx.delete(schema.event).where(eq(schema.event.id, event.id));
      const left = await tx
        .select()
        .from(schema.eventOutcome)
        .where(eq(schema.eventOutcome.eventId, event.id));
      expect(left).toHaveLength(0);
      const [orphan] = await tx
        .select()
        .from(schema.eventNoteSource)
        .where(eq(schema.eventNoteSource.id, source.id));
      expect(orphan?.eventId).toBeNull();
      expect(orphan?.storageKey).toBe(`events/${event.id}/foto.jpg`);
    });
  });
});

describe('event_note after 0031', () => {
  test('accepts waiting_confirm and starts with outcomes_revision 0', async () => {
    await inRolledBackTx(async (tx) => {
      const { event } = await seed(tx);
      const [note] = await tx
        .insert(schema.eventNote)
        .values({ eventId: event.id, status: 'waiting_confirm' })
        .returning();
      expect(note.status).toBe('waiting_confirm');
      expect(note.outcomesRevision).toBe(0);
      expect(note.extractedVersion).toBeNull();
      expect(note.confirmedBy).toBeNull();
    });
  });
});

const DB_DIR = path.join(import.meta.dir, '../../server/db');
const UP = readFileSync(path.join(DB_DIR, 'migrations/0031_event_outcomes.sql'), 'utf8')
  .split('--> statement-breakpoint')
  .filter((chunk) => chunk.replace(/^\s*--.*$/gm, '').trim().length > 0);
/** Rollback statements: one per line that is not a comment (the file keeps each statement on one line). */
const DOWN = readFileSync(path.join(DB_DIR, 'rollback/0031_event_outcomes.down.sql'), 'utf8')
  .split('\n')
  .filter((line) => line.trim() && !line.startsWith('--'));
// 0043's live chunk table references `event_note_source`, so its rollback runs first (newest first).
const DEPENDENT_DOWN = downStatements('0043_meeting_speakers_live');

const tableCount = async (tx: Tx) =>
  Number(
    [
      ...(await tx.execute<{ n: string }>(
        sql.raw(`SELECT count(*) AS n FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name IN ('event_outcome','event_note_source')`),
      )),
    ][0].n,
  );

describe('migration 0031 rollback', () => {
  test('reverts waiting_confirm to draft, drops the tables, re-runs, and 0031 re-applies', async () => {
    await inRolledBackTx(async (tx) => {
      await tx.execute(sql.raw('SET LOCAL client_min_messages = warning'));
      const { event } = await seed(tx);
      await tx.insert(schema.eventNote).values({ eventId: event.id, status: 'waiting_confirm' });
      for (const stmt of [...DEPENDENT_DOWN, ...DOWN, ...DOWN]) await tx.execute(sql.raw(stmt));
      expect(await tableCount(tx)).toBe(0);
      const [note] = [
        ...(await tx.execute<{ status: string }>(
          sql.raw(`SELECT status FROM "event_note" WHERE event_id = '${event.id}'`),
        )),
      ];
      expect(note.status).toBe('draft');

      for (const stmt of UP) await tx.execute(sql.raw(stmt));
      expect(await tableCount(tx)).toBe(2);
    });
  });
});
