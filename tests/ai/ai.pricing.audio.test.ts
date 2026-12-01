/** Per-minute speech-to-text price: cost of an attempt, the ledger row, and the report's audio seconds. */
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { AUDIO_PRICE_DEFAULTS, costUsd, invalidatePrices } from '../../server/ai/ai.pricing';
import { recordUsageNow } from '../../server/ai/ai.usage.record';
import { usageReport } from '../../server/ai/ai.usage.report';
import { db } from '../../server/db';
import { aiModelPrice, aiUsageEvent } from '../../server/db/schema.ai-usage';

let model: string;
beforeEach(() => {
  model = `b3-audio-${crypto.randomUUID().slice(0, 8)}`;
  invalidatePrices();
});
afterEach(async () => {
  await db.delete(aiUsageEvent).where(eq(aiUsageEvent.model, model));
  await db.delete(aiModelPrice).where(eq(aiModelPrice.model, model));
  invalidatePrices();
});

const price = (perMinute: string | null, input = '0', output = '0') =>
  db
    .insert(aiModelPrice)
    .values({
      model,
      inputUsdPerMtok: input,
      outputUsdPerMtok: output,
      usdPerAudioMinute: perMinute,
    });

const event = (audioSeconds: number | null) => ({
  feature: 'meeting_audio' as const,
  slotId: null,
  slotRole: 'env' as const,
  adapter: 'openai_transcription' as const,
  model,
  source: 'feature' as const,
  userId: null,
  turnId: null,
  attempt: 1,
  status: 'ok' as const,
  failureKind: null,
  httpStatus: null,
  latencyMs: 5,
  usage: null,
  audioSeconds,
});

describe('costUsd with audio', () => {
  it('prices 90 s at 0.0045 per minute as 0.00675', async () => {
    await price('0.0045');
    expect(await costUsd(model, null, 90)).toBe(0.00675);
  });

  it('is null without a price row, without a per-minute price, or without seconds', async () => {
    expect(await costUsd(model, null, 90)).toBeNull();
    await price(null);
    invalidatePrices();
    expect(await costUsd(model, null, 90)).toBeNull();
  });

  it('adds the audio part to the token part when both exist', async () => {
    await price('0.006', '1', '2');
    expect(await costUsd(model, { inputTokens: 1_000_000, outputTokens: 0 }, 60)).toBe(1.006);
  });

  it('leaves token-only calls unchanged', async () => {
    await price('0.006', '3', '15');
    expect(await costUsd(model, { inputTokens: 1_000_000, outputTokens: 500_000 })).toBe(10.5);
  });

  it('documents the verified default prices', () => {
    expect(AUDIO_PRICE_DEFAULTS['gpt-transcribe']).toBe(0.0045);
    expect(AUDIO_PRICE_DEFAULTS['whisper-large-v3-turbo']).toBeCloseTo(0.04 / 60, 6);
  });
});

describe('ledger and report', () => {
  it('stores audio_seconds and the per-minute cost on the row', async () => {
    await price('0.0045');
    await recordUsageNow(event(90));
    const [row] = await db.select().from(aiUsageEvent).where(eq(aiUsageEvent.model, model));
    expect(row).toMatchObject({ audioSeconds: 90, costUsd: '0.006750', inputTokens: null });
  });

  it('keeps a failed attempt free of audio seconds and cost', async () => {
    await price('0.0045');
    await recordUsageNow({ ...event(null), status: 'error', failureKind: 'timeout' });
    const [row] = await db.select().from(aiUsageEvent).where(eq(aiUsageEvent.model, model));
    expect(row).toMatchObject({ audioSeconds: null, costUsd: null });
  });

  it('exposes audioSeconds in totals, by feature and by model', async () => {
    await price('0.0045');
    const before = await usageReport(1);
    await recordUsageNow(event(90));
    await recordUsageNow(event(30));
    const after = await usageReport(1);
    expect(after.today.audioSeconds - before.today.audioSeconds).toBe(120);
    expect(after.month.audioSeconds - before.month.audioSeconds).toBe(120);
    expect(after.byModel.find((m) => m.model === model)).toMatchObject({
      audioSeconds: 120,
      priced: true,
    });
    const feature = (r: typeof after) => r.byFeature.find((f) => f.feature === 'meeting_audio');
    expect((feature(after)?.audioSeconds ?? 0) - (feature(before)?.audioSeconds ?? 0)).toBe(120);
    expect(after.daily.at(-1)?.audioSeconds).toBeGreaterThanOrEqual(120);
  });
});
