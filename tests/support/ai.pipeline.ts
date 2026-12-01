/** Shared harness for the AI pipeline e2e tests: a fake OpenAI-compatible provider plus slot and cleanup helpers. */
import { eq, inArray, or } from 'drizzle-orm';
import { resetBreakers } from '../../server/ai/ai.breaker';
import { invalidateAiPolicy } from '../../server/ai/ai.policy.repo';
import { invalidateAiSlots } from '../../server/ai/ai.resolve';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';
import { aiFailoverEvent, aiUsageEvent } from '../../server/db/schema.ai-usage';

export type Mode = 'ok' | '500' | '401' | 'slow';
const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const ENVKEY = 'SIMPLE_PM_AI';
const saved = { master: process.env[MASTER], env: process.env[ENVKEY] };

export const TOOL = { name: 'tool_x', description: 'd', input_schema: { type: 'object' } };
export const CALL = { system: 's', user: 'u', tool: TOOL };

/** A fake provider; the first path segment (`/primary`, `/backup`) picks which mode answers. */
export function startFakeProvider() {
  const modes: Record<string, Mode> = { primary: 'ok', backup: 'ok' };
  const hits: string[] = [];
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const seg = new URL(req.url).pathname.split('/')[1] ?? '';
      hits.push(seg);
      const mode = modes[seg] ?? '500';
      if (mode === '500') return new Response('{"error":"boom"}', { status: 500 });
      if (mode === '401') return new Response('{"error":"no"}', { status: 401 });
      if (mode === 'slow') await Bun.sleep(5000);
      return Response.json({
        choices: [
          {
            finish_reason: 'tool_calls',
            message: {
              tool_calls: [
                { function: { name: TOOL.name, arguments: JSON.stringify({ via: seg }) } },
              ],
            },
          },
        ],
        usage: { prompt_tokens: 3, completion_tokens: 2 },
      });
    },
  });
  return { server, modes, hits, url: (seg: string) => `http://127.0.0.1:${server.port}/${seg}/v1` };
}

/** Creates a user and the primary + backup `task_draft` slots (upsertSlot skips the API-layer SSRF check). */
export async function seedWorld(base: (seg: string) => string, tag: string) {
  process.env[MASTER] = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  delete process.env[ENVKEY];
  const userId = `ai-pipe-${tag}`;
  await db
    .insert(user)
    .values({ id: userId, name: 'Pipe', email: `${userId}@example.test`, emailVerified: true })
    .onConflictDoNothing();
  const slot = (role: 'primary' | 'backup') =>
    upsertSlot(
      {
        feature: 'task_draft',
        role,
        adapter: 'openai_chat',
        preset: 'openai',
        baseUrl: base(role),
        model: `pipe-${tag}-${role}`,
        apiKey: `sk-test-${role}`, // test-only
        timeoutMs: 1000,
      },
      userId,
    );
  const primary = await slot('primary');
  const backup = await slot('backup');
  invalidateAiSlots();
  resetBreakers();
  return { userId, primary: primary.id, backup: backup.id };
}

/** Removes the ledger rows, slots and user this world created, then restores the env. */
export async function teardownWorld(w: { userId: string; primary: string; backup: string }) {
  const ids = [w.primary, w.backup];
  await db.delete(aiUsageEvent).where(inArray(aiUsageEvent.slotId, ids));
  await db
    .delete(aiFailoverEvent)
    .where(or(inArray(aiFailoverEvent.fromSlotId, ids), inArray(aiFailoverEvent.toSlotId, ids)));
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.userId, w.userId));
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.id, ids));
  await db.delete(user).where(eq(user.id, w.userId));
  invalidateAiSlots();
  invalidateAiPolicy();
  resetBreakers();
}

/** Puts the process env back after the file ran. */
export function restoreEnv() {
  if (saved.master === undefined) delete process.env[MASTER];
  else process.env[MASTER] = saved.master;
  if (saved.env === undefined) delete process.env[ENVKEY];
  else process.env[ENVKEY] = saved.env;
}

/** Polls until `read` returns at least `n` rows (ledger writes are fire-and-forget). */
export async function waitRows<T>(read: () => Promise<T[]>, n: number): Promise<T[]> {
  let rows: T[] = [];
  for (let i = 0; i < 100; i++) {
    rows = await read();
    if (rows.length >= n) return rows;
    await Bun.sleep(20);
  }
  return rows;
}
