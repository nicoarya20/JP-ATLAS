/** The meeting_audio slot and the openai_transcription adapter belong together. */
import { describe, expect, it } from 'bun:test';
import { isKeylessAllowed } from '../../server/ai/ai.key-policy';
import { type SaveSlotBody, saveSlot, slotRuleError } from '../../server/ai/ai.slots.save';

const body = (over: Partial<SaveSlotBody>): SaveSlotBody => ({
  preset: 'custom',
  adapter: 'openai_chat',
  baseUrl: 'http://localhost:8080/v1',
  model: 'm',
  enabled: true,
  ...over,
});

describe('slot adapter rule', () => {
  it('allows meeting_audio only with the transcription adapter', () => {
    expect(slotRuleError('meeting_audio', 'openai_transcription')).toBeNull();
    expect(slotRuleError('meeting_audio', 'openai_chat')).toContain('Suara rapat');
    expect(slotRuleError('meeting_audio', 'anthropic_messages')).toContain('Suara rapat');
  });

  it('refuses the transcription adapter on every other feature', () => {
    for (const f of ['default', 'task_draft', 'meeting_photo', 'assistant'] as const) {
      expect(slotRuleError(f, 'openai_transcription')).toContain('hanya bisa dipakai');
    }
    expect(slotRuleError('task_draft', 'openai_chat')).toBeNull();
  });

  it('caps the timeout of chat slots at 60 s but not of transcription slots', () => {
    expect(slotRuleError('task_draft', 'openai_chat', 120_000)).toContain('60 detik');
    expect(slotRuleError('meeting_audio', 'openai_transcription', 300_000)).toBeNull();
  });

  it('saveSlot answers 400 with the Indonesian message before touching anything', async () => {
    const wrong = await saveSlot('meeting_audio', 'primary', body({}), 'actor');
    expect(wrong).toMatchObject({ ok: false, httpStatus: 400, code: 'AI_ADAPTER_NOT_ALLOWED' });
    const other = await saveSlot(
      'task_draft',
      'primary',
      body({ adapter: 'openai_transcription' }),
      'actor',
    );
    expect(other).toMatchObject({ ok: false, httpStatus: 400 });
    if (!other.ok) expect(other.error).toContain('Suara rapat');
  });

  it('a custom whisper-server may run without a key', () => {
    expect(isKeylessAllowed('custom', 'openai_transcription')).toBe(true);
    expect(isKeylessAllowed('groq', 'openai_transcription')).toBe(false);
  });
});
