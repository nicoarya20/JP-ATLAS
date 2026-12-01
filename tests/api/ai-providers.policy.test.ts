import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import Elysia from 'elysia';
import { getAiPolicy, invalidateAiPolicy, updateAiPolicy } from '../../server/ai/ai.policy.repo';
import type { AiPolicy } from '../../server/ai/ai.policy.repo';
import { aiOpsApi } from '../../server/api/ai-ops';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { auditLog, user } from '../../server/db/schema';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';

const root = testUser();
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () => ({
    user: { approvalStatus: 'approved', id: root.id, email: root.email },
  })) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => 'super-admin' as const),
];
const app = new Elysia({ prefix: '/api' }).use(aiOpsApi);
let saved: AiPolicy;
const put = (body: unknown) =>
  app.handle(
    new Request('http://localhost/api/ai-providers/policy', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

beforeAll(async () => {
  await db.insert(user).values(root);
  saved = await getAiPolicy();
});
afterAll(async () => {
  for (const s of spies) s.mockRestore();
  const { updatedAt: _u, ...rest } = saved;
  await updateAiPolicy(rest, root.id as string, { replace: true });
  await db.delete(auditLog).where(eq(auditLog.actorId, root.id as string));
  await db.delete(user).where(eq(user.id, root.id as string));
  invalidateAiPolicy();
});

describe('GET policy', () => {
  test('returns policy, limitable features and the four roles', async () => {
    const res = await app.handle(new Request('http://localhost/api/ai-providers/policy'));
    expect(res.status).toBe(200);
    const j = (await res.json()) as any;
    expect(j.roles).toEqual(['member', 'project_manager', 'admin', 'super-admin']);
    expect(j.features).toContain('task_draft');
    expect(j.features).not.toContain('default');
    expect(j.policy.assistantRetentionDays).toBeGreaterThan(0);
  });
});

describe('PUT policy', () => {
  test('rejects invalid values with INVALID_POLICY', async () => {
    const bads: unknown[] = [
      { featureDailyCalls: { task_draft: -1 } },
      { featureDailyCalls: { task_draft: 1.5 } },
      { featureDailyCalls: { nope: 3 } },
      { globalDailyTokenCap: -5 },
      { assistantDailyMessages: { member: null } },
      { assistantDailyMessages: { ghost: 5 } },
      { assistantRetentionDays: 0 },
      { assistantRetentionDays: 366 },
      { assistantTone: 'x'.repeat(501) },
    ];
    for (const b of bads) {
      const res = await put(b);
      expect(res.status).toBe(400);
      expect(((await res.json()) as any).code).toBe('INVALID_POLICY');
    }
  });

  test('saves, merges, returns the DTO and writes an audit entry', async () => {
    const res = await put({
      featureDailyCalls: { task_draft: 7, meeting_photo: null },
      globalDailyTokenCap: 123456,
      assistantDailyMessages: { member: 11 },
      assistantRetentionDays: 90,
      assistantTone: 'Ramah dan singkat',
    });
    expect(res.status).toBe(200);
    const { policy } = (await res.json()) as any;
    expect(policy).toMatchObject({
      featureDailyCalls: { task_draft: 7, meeting_photo: null },
      globalDailyTokenCap: 123456,
      assistantRetentionDays: 90,
      assistantTone: 'Ramah dan singkat',
    });
    expect(policy.assistantDailyMessages.member).toBe(11);
    expect(policy.assistantDailyMessages.admin).toBeGreaterThan(0);
    expect(policy.updatedAt).toBeString();
    // a second partial PUT keeps the other features and clears the cap
    const two = (await (await put({ globalDailyTokenCap: null })).json()) as any;
    expect(two.policy.globalDailyTokenCap).toBeNull();
    expect(two.policy.featureDailyCalls.task_draft).toBe(7);
    await Bun.sleep(50);
    const audits = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.actorId, root.id as string));
    const entry = audits.find((a) => a.action === 'ai_policy.update');
    expect(entry).toBeDefined();
    expect(JSON.stringify(entry?.meta)).not.toContain('Ramah');
  });
});
