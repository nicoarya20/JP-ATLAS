/** `meeting_speakers` and the AssemblyAI adapter belong together; the slot has no default or env fallback. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import {
  defaultPresetFor,
  presetDefaultsFor,
  presetsFor,
} from '../../app/lib/ai-providers-presets';
import { isKeylessAllowed } from '../../server/ai/ai.key-policy';
import {
  describeSources,
  invalidateAiSlots,
  resolveAi,
  resolveCandidates,
} from '../../server/ai/ai.resolve';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { presetRuleError, saveSlot, slotRuleError } from '../../server/ai/ai.slots.save';
import { db } from '../../server/db';
import { aiProviderSlot, user } from '../../server/db/schema';

const MASTER = 'SIMPLE_PM_AI_MASTER_KEY';
const GROQ_ENV = 'GROQ_API_KEY';
const ACTOR = `ai-speakers-${crypto.randomUUID().slice(0, 8)}`;
const saved = { m: process.env[MASTER], g: process.env[GROQ_ENV] };
const FEATURES = ['default', 'meeting_speakers'] as const;

const slot = (feature: 'default' | 'meeting_speakers', over: { enabled?: boolean } = {}) =>
  upsertSlot(
    feature === 'default'
      ? {
          feature,
          adapter: 'openai_chat',
          preset: 'openai',
          baseUrl: 'https://api.openai.com/v1',
          model: 'chat-model',
          apiKey: 'sk-test-default-key', // test-only
        }
      : {
          feature,
          adapter: 'assemblyai_transcription',
          preset: 'assemblyai',
          baseUrl: 'https://api.assemblyai.com',
          model: 'assemblyai-stt-3-7',
          apiKey: 'aai-test-key', // test-only
          timeoutMs: 120_000,
          ...over,
        },
    ACTOR,
  );

async function cleanup() {
  await db.delete(aiProviderSlot).where(inArray(aiProviderSlot.feature, [...FEATURES]));
  await db.delete(user).where(eq(user.id, ACTOR));
}

describe('slot adapter rule for meeting_speakers', () => {
  it('allows meeting_speakers only with the AssemblyAI adapter', () => {
    expect(slotRuleError('meeting_speakers', 'assemblyai_transcription')).toBeNull();
    for (const a of ['openai_chat', 'anthropic_messages', 'openai_transcription'] as const) {
      expect(slotRuleError('meeting_speakers', a)).toContain('Pemisah pembicara');
    }
  });

  it('refuses the AssemblyAI adapter on every other feature', () => {
    for (const f of ['default', 'task_draft', 'assistant'] as const) {
      expect(slotRuleError(f, 'assemblyai_transcription')).toBe(
        'Adapter AssemblyAI hanya bisa dipakai oleh fitur Pemisah pembicara.',
      );
    }
    // Suara rapat names its own adapter first.
    expect(slotRuleError('meeting_audio', 'assemblyai_transcription')).toContain('Suara rapat');
  });

  it('accepts the long speech timeout and always needs a key', () => {
    expect(slotRuleError('meeting_speakers', 'assemblyai_transcription', 300_000)).toBeNull();
    expect(isKeylessAllowed('assemblyai', 'assemblyai_transcription')).toBe(false);
    expect(isKeylessAllowed('custom', 'assemblyai_transcription')).toBe(false);
  });
});

describe('preset rule for AssemblyAI', () => {
  it('binds the assemblyai preset and adapter to each other', () => {
    expect(presetRuleError('assemblyai', 'assemblyai_transcription')).toBeNull();
    expect(presetRuleError('assemblyai', 'openai_chat')).toBe(
      'Penyedia AssemblyAI hanya bisa memakai adapter AssemblyAI (pemisah pembicara).',
    );
    for (const p of ['custom', 'openai', 'groq'] as const) {
      expect(presetRuleError(p, 'assemblyai_transcription')).toBe(
        'Adapter AssemblyAI hanya bisa dipakai dengan penyedia AssemblyAI.',
      );
    }
    expect(presetRuleError('custom', 'openai_transcription')).toBeNull();
  });

  it('saveSlot refuses a mismatch with 400 before touching anything', async () => {
    const res = await saveSlot(
      'meeting_speakers',
      'primary',
      {
        preset: 'custom',
        adapter: 'assemblyai_transcription',
        baseUrl: 'https://api.assemblyai.com',
        model: 'assemblyai-stt-3-7',
        enabled: true,
      },
      'actor',
    );
    expect(res).toMatchObject({ ok: false, httpStatus: 400, code: 'AI_ADAPTER_NOT_ALLOWED' });
  });
});

describe('settings form presets', () => {
  it('offers only AssemblyAI for meeting_speakers and hides it from chat slots', () => {
    expect(presetsFor('meeting_speakers')).toEqual(['assemblyai']);
    expect(defaultPresetFor('meeting_speakers')).toBe('assemblyai');
    expect(presetDefaultsFor('assemblyai', 'meeting_speakers')).toMatchObject({
      adapter: 'assemblyai_transcription',
      baseUrl: 'https://api.assemblyai.com',
    });
    expect(presetsFor('task_draft')).not.toContain('assemblyai');
    expect(presetsFor('meeting_audio')).not.toContain('assemblyai');
  });
});

describe('meeting_speakers resolution', () => {
  beforeEach(async () => {
    process.env[MASTER] = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
      'base64',
    );
    process.env[GROQ_ENV] = 'gsk-test-not-real'; // test-only: must not leak into meeting_speakers
    await cleanup();
    await db.insert(user).values({
      id: ACTOR,
      name: 'Speakers',
      email: `${ACTOR}@example.test`,
      emailVerified: true,
    });
    invalidateAiSlots();
  });
  afterEach(async () => {
    await cleanup();
    invalidateAiSlots();
  });
  afterAll(() => {
    for (const [k, v] of [
      [MASTER, saved.m],
      [GROQ_ENV, saved.g],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it('is not configured with only a default slot and GROQ_API_KEY', async () => {
    await slot('default');
    invalidateAiSlots();
    expect(await resolveAi('meeting_speakers')).toBeNull();
    expect(await resolveCandidates('meeting_speakers')).toEqual([]);
    const row = (await describeSources()).features.find((f) => f.feature === 'meeting_speakers');
    expect(row).toMatchObject({ active: 'none', usable: false });
  });

  it('uses its own slot, with the speech timeout', async () => {
    await slot('meeting_speakers');
    invalidateAiSlots();
    expect(await resolveAi('meeting_speakers')).toMatchObject({
      adapter: 'assemblyai_transcription',
      source: 'db',
      apiKey: 'aai-test-key',
      baseUrl: 'https://api.assemblyai.com',
      timeoutMs: 120_000,
    });
  });

  it('a disabled slot leaves the feature unconfigured', async () => {
    await slot('meeting_speakers', { enabled: false });
    invalidateAiSlots();
    expect(await resolveAi('meeting_speakers')).toBeNull();
  });
});
