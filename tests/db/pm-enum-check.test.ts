import { afterAll, describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { db } from '../../server/db';
import * as enums from '../../server/pm/enums';
import {
  lit,
  newId,
  type Parents,
  projectInsert,
  TAG,
  TARGETS,
  TUPLES_WITHOUT_COLUMN,
  userInsert,
} from './pm-enum-check.targets';

// Every enum tuple of server/pm/enums.ts is the single source of a DB CHECK (`<table>_<column>_check`). For each
// column it backs this proves, against the migrated test DB: (1) the CHECK lists exactly the tuple's values,
// (2) each value can be INSERTed, (3) a wild value is rejected with that very constraint. Every statement runs in
// a transaction that is rolled back; ids carry TAG so any leak is identifiable and asserted to be absent.
const PG_CHECK_VIOLATION = '23514';
// Name -> values of every tuple enums.ts exports (the type-only exports are not arrays, so they drop out).
const ALL_TUPLES = Object.fromEntries(
  Object.entries(enums).filter(([, value]) => Array.isArray(value)),
) as Record<string, readonly string[]>;
const WILD_VALUE = 'wild_value'; // test-only

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}

const tupleValues = (name: string) => [...ALL_TUPLES[name]];

/** Runs `fn` in a transaction that is always rolled back, with one project, kind and user ready as parents. */
async function inRolledBackTx(fn: (tx: Tx, parents: Parents) => Promise<void>): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const parents: Parents = { userId: newId(), projectId: newId(), kindId: newId() };
      await tx.execute(sql.raw(userInsert(parents.userId)));
      await tx.execute(sql.raw(projectInsert({ id: parents.projectId })));
      await tx.execute(
        sql.raw(`INSERT INTO "task_kind" ("id","project_id","name","base_kind","position")
          VALUES (${lit(parents.kindId)},${lit(parents.projectId)},'Tugas','task',0)`), // test-only
      );
      await fn(tx, parents);
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
}

/** Runs one statement in a savepoint and returns the Postgres error code + constraint it raised. */
async function violation(tx: Tx, text: string) {
  try {
    await tx.transaction((sp) => sp.execute(sql.raw(text)));
  } catch (e) {
    const cause = ((e as { cause?: unknown }).cause ?? e) as {
      code?: string;
      constraint_name?: string;
    };
    return { code: cause.code, constraint: cause.constraint_name };
  }
  throw new Error(`statement was accepted but should have been rejected: ${text}`);
}

describe('enums.ts tuples <-> DB CHECK constraints', () => {
  afterAll(async () => {
    // Everything ran in rolled-back transactions; this proves no TAG row survived in any table the tests touch.
    const leaked = await db.execute<{ n: string }>(sql`
      SELECT (SELECT count(*) FROM "user" WHERE id LIKE ${`${TAG}-%`})
           + (SELECT count(*) FROM project WHERE id LIKE ${`${TAG}-%`})
           + (SELECT count(*) FROM profile WHERE id LIKE ${`${TAG}-%`}) AS n`);
    expect(Number([...leaked][0].n)).toBe(0);
  });

  it('every tuple exported by enums.ts is covered by a target or listed as having no column yet', () => {
    const exported = Object.keys(ALL_TUPLES);
    const covered = new Set([...TARGETS.map((t) => t.tuple), ...TUPLES_WITHOUT_COLUMN]);
    expect(exported.sort()).toEqual([...covered].sort());
  });

  it.each(TARGETS.map((t) => [`${t.table}.${t.column}`, t] as const))(
    '%s: the CHECK lists exactly the tuple values',
    async (_label, target) => {
      const name = `${target.table}_${target.column}_check`;
      const [row] = await db.execute<{ definition: string }>(sql`
        SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
        WHERE contype = 'c' AND conname = ${name} AND conrelid = ${`public.${target.table}`}::regclass`);
      expect(row).toBeDefined();
      const listed = [...row.definition.matchAll(/'([^']*)'/g)].map((m) => m[1]);
      expect(listed.sort()).toEqual(tupleValues(target.tuple).sort());
    },
  );

  for (const target of TARGETS) {
    const label = `${target.table}.${target.column}`;

    it(`${label}: every valid value can be inserted`, async () => {
      await inRolledBackTx(async (tx, parents) => {
        for (const value of tupleValues(target.tuple)) {
          const { setup, statement } = target.plan(value, parents);
          for (const text of setup) await tx.execute(sql.raw(text));
          await tx.execute(sql.raw(statement));
        }
      });
    });

    it(`${label}: a wild value is rejected by ${target.table}_${target.column}_check`, async () => {
      await inRolledBackTx(async (tx, parents) => {
        const { setup, statement } = target.plan(WILD_VALUE, parents);
        for (const text of setup) await tx.execute(sql.raw(text));
        expect(await violation(tx, statement)).toEqual({
          code: PG_CHECK_VIOLATION,
          constraint: `${target.table}_${target.column}_check`,
        });
      });
    });
  }
});
