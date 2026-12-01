/** Client logic of the speech-to-text slot (/dev/ai) and its prices (/dev/ai-usage). */
import { describe, expect, it } from 'bun:test';
import { audioPriceFor } from '../app/lib/ai-audio-prices';
import {
  AUDIO_PRESETS,
  AUDIO_TIMEOUT_MAX_MS,
  defaultPresetFor,
  presetDefaultsFor,
  presetsFor,
} from '../app/lib/ai-providers-presets';
import { formatAudioMinutes } from '../app/lib/ai-usage-format';
import { AUDIO_PRICE_DEFAULTS } from '../server/ai/ai.pricing';

describe('meeting_audio provider presets', () => {
  it('offers only Groq, OpenAI and Custom, with Groq first', () => {
    expect(presetsFor('meeting_audio')).toEqual(['groq', 'openai', 'custom']);
    expect(defaultPresetFor('meeting_audio')).toBe('groq');
    expect(presetsFor('task-ai' as never)).toContain('anthropic');
    expect(defaultPresetFor('task-ai' as never)).toBe('anthropic');
  });

  it('fixes the transcription adapter and the right models', () => {
    for (const p of AUDIO_PRESETS) {
      expect(presetDefaultsFor(p, 'meeting_audio').adapter).toBe('openai_transcription');
    }
    expect(presetDefaultsFor('groq', 'meeting_audio').model).toBe('whisper-large-v3-turbo');
    expect(presetDefaultsFor('openai', 'meeting_audio').model).toBe('gpt-transcribe');
    expect(presetDefaultsFor('custom', 'meeting_audio').keyOptional).toBe(true);
    expect(presetDefaultsFor('openai', 'task-ai' as never).adapter).toBe('openai_chat');
  });

  it('allows a 300 s timeout for audio', () => {
    expect(AUDIO_TIMEOUT_MAX_MS).toBe(300_000);
  });
});

describe('audio minutes and prices', () => {
  it('formats seconds as minutes with one decimal in id-ID', () => {
    expect(formatAudioMinutes(90)).toBe('1,5');
    expect(formatAudioMinutes(0)).toBe('0,0');
    expect(formatAudioMinutes(6000)).toBe('100,0');
  });

  it('prefills the published price per model and stays in sync with the server', () => {
    expect(audioPriceFor(' GPT-Transcribe ')).toBe(0.0045);
    expect(audioPriceFor('gpt-5-mini')).toBeNull();
    for (const [model, price] of Object.entries(AUDIO_PRICE_DEFAULTS)) {
      expect(audioPriceFor(model)).toBe(price);
    }
  });
});
