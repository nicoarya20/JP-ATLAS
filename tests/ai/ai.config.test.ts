import { describe, expect, it } from 'bun:test';
import { AI_PROVIDERS, envAiConfig, providerOfKey } from '../../server/ai/ai.config';

describe('envAiConfig', () => {
  it('is off without SIMPLE_PM_AI, and a blank value counts as unset', () => {
    expect(envAiConfig({})).toBeNull();
    expect(envAiConfig({ SIMPLE_PM_AI: '' })).toBeNull();
  });

  it('ignores the old ANTHROPIC_API_KEY name', () => {
    expect(envAiConfig({ ANTHROPIC_API_KEY: 'old-name-key' })).toBeNull(); // test-only
  });

  it('reads the key and trims it', () => {
    expect(envAiConfig({ SIMPLE_PM_AI: ' k ' })?.apiKey).toBe('k');
  });

  it('defaults the token cap to 4000 so a full project draft fits', () => {
    expect(envAiConfig({ SIMPLE_PM_AI: 'k' })?.maxTokens).toBe(4000);
  });

  it('reads the SIMPLE_PM_AI_* overrides and caps the token budget at 8000', () => {
    const cfg = envAiConfig({
      SIMPLE_PM_AI: 'k',
      SIMPLE_PM_AI_MODEL: 'some-model',
      SIMPLE_PM_AI_TIMEOUT_MS: '2000',
      SIMPLE_PM_AI_MAX_TOKENS: '99999',
      SIMPLE_PM_AI_BASE_URL: 'http://proxy.invalid///', // test-only
    });
    expect(cfg).toMatchObject({
      model: 'some-model',
      timeoutMs: 2000,
      maxTokens: 8000,
      baseUrl: 'http://proxy.invalid',
    });
  });

  it('does not read the old TASK_AI_* names', () => {
    const cfg = envAiConfig({
      SIMPLE_PM_AI: 'k',
      TASK_AI_MAX_TOKENS: '7000',
      TASK_AI_MODEL: 'old',
    });
    expect(cfg?.maxTokens).toBe(4000);
    expect(cfg?.model).not.toBe('old');
  });
});

describe('provider by key prefix', () => {
  it('sends an sk-ant- key to Anthropic with x-api-key and the Anthropic default model', () => {
    const cfg = envAiConfig({ SIMPLE_PM_AI: 'sk-ant-api03-fake' }); // test-only
    expect(cfg).toMatchObject({
      provider: 'anthropic',
      keyRecognized: true,
      auth: 'x-api-key',
      baseUrl: 'https://api.anthropic.com',
      model: 'claude-haiku-5-5',
    });
  });

  it('sends an sk-or- key to OpenRouter with a bearer header and the OpenRouter model id', () => {
    const cfg = envAiConfig({ SIMPLE_PM_AI: 'sk-or-v1-fake' }); // test-only
    expect(cfg).toMatchObject({
      provider: 'openrouter',
      keyRecognized: true,
      auth: 'bearer',
      baseUrl: 'https://openrouter.ai/api',
      model: 'anthropic/claude-haiku-5.5',
    });
  });

  it('treats an unknown prefix as Anthropic but flags it as unrecognized', () => {
    expect(providerOfKey('sk-cp-something')).toBe('anthropic');
    const cfg = envAiConfig({ SIMPLE_PM_AI: 'sk-cp-something' }); // test-only
    expect(cfg?.provider).toBe('anthropic');
    expect(cfg?.keyRecognized).toBe(false);
  });

  it('lets SIMPLE_PM_AI_MODEL and _BASE_URL override the OpenRouter preset', () => {
    const cfg = envAiConfig({
      SIMPLE_PM_AI: 'sk-or-v1-fake', // test-only
      SIMPLE_PM_AI_MODEL: 'anthropic/claude-sonnet-5.5',
      SIMPLE_PM_AI_BASE_URL: 'http://proxy.invalid/', // test-only
    });
    expect(cfg).toMatchObject({
      provider: 'openrouter',
      auth: 'bearer',
      model: 'anthropic/claude-sonnet-5.5',
      baseUrl: 'http://proxy.invalid',
    });
  });

  it('keeps one preset per provider', () => {
    expect(Object.keys(AI_PROVIDERS).sort()).toEqual(['anthropic', 'openrouter']);
  });
});
