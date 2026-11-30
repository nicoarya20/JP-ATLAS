/**
 * Shared harness of the meeting outcome suites: the outcome routers mounted on their final prefix
 * (they are not yet part of `eventsApi`), with the uniform error plugin, plus a seed for outcome
 * rows so a suite can start from "waiting for confirmation" without calling the AI.
 */
import { eq } from 'drizzle-orm';
import { Elysia } from 'elysia';
import { eventOutcomesApi } from '../../server/api/app-events.outcomes';
import { eventOutcomesExtractApi } from '../../server/api/app-events.outcomes.extract';
import { apiErrorPlugin } from '../../server/api-error';
import { db } from '../../server/db';
import { eventNote, eventOutcome } from '../../server/db/schema';
import type { Json } from '../support/api';

export const outcomesRouter = new Elysia({ prefix: '/api/app/events' })
  .use(apiErrorPlugin())
  .use(eventOutcomesApi)
  .use(eventOutcomesExtractApi);

export type Out = { status: number; body: Json; headers: Headers };

/** One JSON request through the outcome routers; `path` is relative to `/api/app/events`. */
export async function send(method: string, path: string, body?: unknown): Promise<Out> {
  const res = await outcomesRouter.handle(
    new Request(`http://localhost/api/app/events${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return {
    status: res.status,
    body: (await res.json().catch(() => null)) as Json,
    headers: res.headers,
  };
}

export type SeedItem = Partial<typeof eventOutcome.$inferInsert> & { text: string };

/**
 * Inserts outcome rows in the given order and marks the minutes `waiting_confirm`, the state an
 * extraction leaves; returns the row ids and the minutes' outcome revision.
 */
export async function seedOutcomes(
  eventId: string,
  items: readonly SeedItem[],
): Promise<{ ids: string[]; revision: number }> {
  const rows = items.length
    ? await db
        .insert(eventOutcome)
        .values(items.map((it, i) => ({ kind: 'task' as const, position: i, ...it, eventId })))
        .returning({ id: eventOutcome.id })
    : [];
  const [note] = await db
    .update(eventNote)
    .set({ status: 'waiting_confirm' })
    .where(eq(eventNote.eventId, eventId))
    .returning({ revision: eventNote.outcomesRevision });
  return { ids: rows.map((r) => r.id), revision: note?.revision ?? 0 };
}

/** The outcome rows of an event in position order, straight from the table. */
export const outcomeRows = (eventId: string) =>
  db
    .select()
    .from(eventOutcome)
    .where(eq(eventOutcome.eventId, eventId))
    .orderBy(eventOutcome.position);
