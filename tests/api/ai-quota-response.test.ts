/** A call over a daily AI limit answers 403 AI_QUOTA_EXCEEDED with `resetAt`, before any provider call. */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import * as quotaMod from '../../server/ai/ai.quota';
import { aiQuotaResponse } from '../../server/ai/ai.respond';
import { expectApiError } from '../support/api';
import { installProjectDraftHarness, modelAnswer } from '../support/project-draft-harness';

const { auth, provider, f, draft, answerWith } = installProjectDraftHarness('aiquota');
const RESET = new Date('2026-12-02T00:00:00.000Z');
let admit: ReturnType<typeof spyOn> | null = null;
afterEach(() => admit?.mockRestore());

describe('aiQuotaResponse', () => {
  it('builds the 403 body with an ISO resetAt', () => {
    expect(aiQuotaResponse(new quotaMod.AiQuotaError(RESET))).toEqual({
      http: 403,
      body: {
        error: 'Kuota AI hari ini habis, coba lagi besok',
        code: 'AI_QUOTA_EXCEEDED',
        resetAt: '2026-12-02T00:00:00.000Z',
      },
    });
  });
});

describe('POST /app/projects/draft over quota', () => {
  it('answers 403 AI_QUOTA_EXCEEDED and never calls the provider', async () => {
    admit = spyOn(quotaMod, 'admitCall').mockRejectedValue(new quotaMod.AiQuotaError(RESET));
    auth.as(await f.user({ role: 'project_manager' }));
    const res = await draft();
    expectApiError(res, 403, 'AI_QUOTA_EXCEEDED');
    expect(res.body.error).toBe('Kuota AI hari ini habis, coba lagi besok');
    expect(res.body.resetAt).toBe(RESET.toISOString());
    expect(provider.calls).toHaveLength(0);
  });

  it('still answers 200 when the quota admits the call', async () => {
    admit = spyOn(quotaMod, 'admitCall').mockResolvedValue(undefined);
    auth.as(await f.user({ role: 'project_manager' }));
    answerWith(modelAnswer());
    expect((await draft()).status).toBe(200);
    expect(admit).toHaveBeenCalledTimes(1);
    expect(admit.mock.calls[0]?.[0]).toMatchObject({ feature: 'project_draft', source: 'feature' });
  });
});
