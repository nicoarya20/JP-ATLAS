import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { asc, eq, inArray, or } from 'drizzle-orm';
import { breakerView, resetBreakers } from '../../server/ai/ai.breaker';
import { runTool } from '../../server/ai/ai.run';
import { AiUnavailableError } from '../../server/ai/ai.types';
import { db } from '../../server/db';
import { aiFailoverEvent, aiUsageEvent } from '../../server/db/schema.ai-usage';
import {
  CALL,
  restoreEnv,
  seedWorld,
  startFakeProvider,
  teardownWorld,
  waitRows,
} from '../support/ai.pipeline';

const fake = startFakeProvider();
let w: Awaited<ReturnType<typeof seedWorld>>;
const ctx = () => ({ feature: 'task_draft', userId: w.userId, source: 'feature' }) as const;
const usage = () =>
  db
    .select()
    .from(aiUsageEvent)
    .where(eq(aiUsageEvent.userId, w.userId))
    .orderBy(asc(aiUsageEvent.createdAt), asc(aiUsageEvent.attempt));

beforeAll(async () => {
  w = await seedWorld(fake.url, 'e2e');
});
beforeEach(() => {
  fake.modes.primary = 'ok';
  fake.modes.backup = 'ok';
  fake.hits.length = 0;
  resetBreakers();
});
afterEach(async () => {
  await Bun.sleep(30);
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, w.userId));
  await db
    .delete(aiFailoverEvent)
    .where(
      or(
        inArray(aiFailoverEvent.fromSlotId, [w.primary, w.backup]),
        inArray(aiFailoverEvent.toSlotId, [w.primary, w.backup]),
      ),
    );
});
afterAll(async () => {
  fake.server.stop(true);
  await teardownWorld(w);
  restoreEnv();
});

describe('AI pipeline e2e: failover', () => {
  it('answers from the primary with one ok ledger row', async () => {
    const r = await runTool(ctx(), CALL);
    expect(r.value).toEqual({ via: 'primary' });
    const rows = await waitRows(usage, 1);
    expect(rows.map((x) => [x.attempt, x.status, x.slotRole])).toEqual([[1, 'ok', 'primary']]);
  });

  it('recovers on a primary 500 with attempts 1 (error) and 2 (ok) and a failover event', async () => {
    fake.modes.primary = '500';
    const r = await runTool(ctx(), CALL);
    expect(r.value).toEqual({ via: 'backup' });
    const rows = await waitRows(usage, 2);
    expect(rows.map((x) => [x.attempt, x.status, x.slotId, x.failureKind, x.httpStatus])).toEqual([
      [1, 'error', w.primary, 'http_server', 500],
      [2, 'ok', w.backup, null, null],
    ]);
    const ev = await waitRows(
      () => db.select().from(aiFailoverEvent).where(eq(aiFailoverEvent.fromSlotId, w.primary)),
      1,
    );
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({
      toSlotId: w.backup,
      outcome: 'recovered',
      failureKind: 'http_server',
      httpStatus: 500,
      feature: 'task_draft',
    });
  });

  it('records an exhausted failover when both slots fail', async () => {
    fake.modes.primary = '500';
    fake.modes.backup = '500';
    await expect(runTool(ctx(), CALL)).rejects.toBeInstanceOf(AiUnavailableError);
    const rows = await waitRows(usage, 2);
    expect(rows.map((x) => x.status)).toEqual(['error', 'error']);
    const ev = await waitRows(
      () => db.select().from(aiFailoverEvent).where(eq(aiFailoverEvent.fromSlotId, w.backup)),
      1,
    );
    expect(ev[0]?.outcome).toBe('exhausted');
  });
});

describe('AI pipeline e2e: breaker', () => {
  it('opens after 3 failures and then skips the primary', async () => {
    fake.modes.primary = '500';
    for (let i = 0; i < 3; i++) await runTool(ctx(), CALL);
    expect(breakerView(w.primary)).toMatchObject({ state: 'open', failures: 3 });
    fake.hits.length = 0;
    const r = await runTool(ctx(), CALL);
    expect(r.value).toEqual({ via: 'backup' });
    expect(fake.hits).toEqual(['backup']);
    expect(breakerView(w.backup).state).toBe('closed');
  });
});

describe('AI pipeline e2e: hard failure', () => {
  it('marks the slot red on a 401 and does not fail over to the backup', async () => {
    fake.modes.primary = '401';
    await expect(runTool(ctx(), CALL)).rejects.toMatchObject({ reason: 'auth' });
    expect(fake.hits).toEqual(['primary']);
    expect(breakerView(w.primary).hard).toBe('auth');
    const rows = await waitRows(usage, 1);
    await Bun.sleep(100);
    const all = await usage();
    expect(rows).toHaveLength(1);
    expect(all.map((x) => [x.attempt, x.slotId, x.failureKind, x.httpStatus])).toEqual([
      [1, w.primary, 'auth', 401],
    ]);
    const ev = await db
      .select()
      .from(aiFailoverEvent)
      .where(eq(aiFailoverEvent.fromSlotId, w.primary));
    expect(ev).toHaveLength(0);
  });
});
