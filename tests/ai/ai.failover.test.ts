import { afterAll, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { failoverAllowed, recordFailover } from '../../server/ai/ai.failover';
import type { AiFailure } from '../../server/ai/ai.types';
import { db } from '../../server/db';
import { aiFailoverEvent } from '../../server/db/schema';

const TURN = `fo-test-${crypto.randomUUID().slice(0, 8)}`;
const POLL_MS = 25;
const POLL_TRIES = 40;

/** Polls the fire-and-forget insert instead of a long fixed sleep (test-hygiene rule). */
async function eventsFor(turnId: string, min: number) {
  let rows = await db.select().from(aiFailoverEvent).where(eq(aiFailoverEvent.turnId, turnId));
  for (let i = 0; i < POLL_TRIES && rows.length < min; i++) {
    await Bun.sleep(POLL_MS);
    rows = await db.select().from(aiFailoverEvent).where(eq(aiFailoverEvent.turnId, turnId));
  }
  return rows;
}

afterAll(async () => {
  await db.delete(aiFailoverEvent).where(eq(aiFailoverEvent.turnId, TURN));
});

describe('failoverAllowed', () => {
  it('allows only transient failures', () => {
    const allowed: AiFailure[] = ['network', 'timeout', 'rate_limited', 'http_server'];
    const blocked: AiFailure[] = ['auth', 'not_found', 'unsupported', 'http_client'];
    for (const k of allowed) expect(failoverAllowed(k)).toBe(true);
    for (const k of blocked) expect(failoverAllowed(k)).toBe(false);
  });
});

describe('recordFailover', () => {
  it('inserts an event without blocking the caller', async () => {
    const r = recordFailover({
      feature: 'task_draft',
      turnId: TURN,
      fromSlotId: null,
      toSlotId: null,
      failureKind: 'timeout',
      httpStatus: 504,
      outcome: 'exhausted',
    });
    expect(r).toBeUndefined();
    const rows = await eventsFor(TURN, 1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      feature: 'task_draft',
      failureKind: 'timeout',
      httpStatus: 504,
      outcome: 'exhausted',
    });
  });

  it('does not throw when the insert fails (unknown slot id)', async () => {
    recordFailover({
      feature: 'task_draft',
      turnId: TURN,
      fromSlotId: 'no-such-slot',
      toSlotId: null,
      failureKind: 'network',
      httpStatus: null,
      outcome: 'recovered',
    });
    await Bun.sleep(POLL_MS * 4);
    const rows = await db.select().from(aiFailoverEvent).where(eq(aiFailoverEvent.turnId, TURN));
    expect(rows.every((r) => r.fromSlotId !== 'no-such-slot')).toBe(true);
  });
});
