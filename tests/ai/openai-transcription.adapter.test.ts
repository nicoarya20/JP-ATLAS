/** Speech-to-text adapter: multipart fields, duration, text clean-up and failure classification. */
import { describe, expect, it } from 'bun:test';
import {
  normaliseTranscript,
  transcribeOpenAi,
} from '../../server/ai/adapters/openai-transcription.adapter';
import { transcriptionsUrl } from '../../server/ai/ai.endpoint';
import { AiUnavailableError, type CallConfig } from '../../server/ai/ai.types';
import { installProviderStub, jsonResponse } from '../support/ai';

const cfg = (over: Partial<CallConfig> = {}): CallConfig => ({
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'bearer',
  apiKey: 'test-key-not-real', // test-only
  baseUrl: 'https://stt.example.test/openai/v1/',
  model: 'whisper-large-v3-turbo',
  timeoutMs: 500,
  maxTokens: 1,
  adapter: 'openai_transcription',
  ...over,
});
const input = {
  audio: new Blob(['RIFFxxxx'], { type: 'audio/wav' }),
  filename: 'rapat.wav',
};

const provider = installProviderStub();
const formOf = (i: number) => provider.calls[i]?.init.body as FormData;
const form = () => formOf(0);

async function failureOf(p: Promise<unknown>): Promise<AiUnavailableError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AiUnavailableError);
    return e as AiUnavailableError;
  }
  throw new Error('expected AiUnavailableError');
}

describe('transcribeOpenAi request', () => {
  it('posts multipart to {base}/audio/transcriptions with file, model, language and prompt', async () => {
    provider.on(() => jsonResponse({ text: 'halo' }));
    await transcribeOpenAi(cfg(), { ...input, language: 'id', prompt: 'Budi, Sari' });
    const call = provider.calls[0];
    expect(call?.url).toBe('https://stt.example.test/openai/v1/audio/transcriptions');
    expect(transcriptionsUrl('https://x.test/v1///')).toBe(
      'https://x.test/v1/audio/transcriptions',
    );
    expect(call?.init.method).toBe('POST');
    expect(call?.init.headers).toEqual({ authorization: 'Bearer test-key-not-real' });
    const f = form();
    expect(f.get('model')).toBe('whisper-large-v3-turbo');
    expect(f.get('language')).toBe('id');
    expect(f.get('prompt')).toBe('Budi, Sari');
    expect((f.get('file') as File).name).toBe('rapat.wav');
  });

  it('leaves out language and prompt when not given, and sends no auth header without a key', async () => {
    provider.on(() => jsonResponse({ text: '' }));
    await transcribeOpenAi(cfg({ apiKey: '' }), input);
    expect(form().has('language')).toBe(false);
    expect(form().has('prompt')).toBe(false);
    expect(provider.calls[0]?.init.headers).toEqual({});
  });

  it('asks verbose_json from whisper models and plain json from gpt-transcribe', async () => {
    provider.on(() => jsonResponse({ text: 'a' }));
    await transcribeOpenAi(cfg(), input);
    await transcribeOpenAi(cfg({ model: 'gpt-transcribe' }), input);
    expect(formOf(0).get('response_format')).toBe('verbose_json');
    expect(formOf(1).get('response_format')).toBe('json');
  });
});

describe('transcribeOpenAi response', () => {
  it('reads the duration from `duration` (verbose_json)', async () => {
    provider.on(() => jsonResponse({ text: 'x', duration: 51.4 }));
    expect((await transcribeOpenAi(cfg(), input)).durationSeconds).toBe(51);
  });

  it('reads the duration from `usage.seconds` and returns the raw usage', async () => {
    provider.on(() => jsonResponse({ text: 'x', usage: { type: 'duration', seconds: 90 } }));
    const r = await transcribeOpenAi(cfg({ model: 'gpt-transcribe' }), input);
    expect(r.durationSeconds).toBe(90);
    expect(r.usage).toEqual({ type: 'duration', seconds: 90 });
  });

  it('has a null duration when the provider reports none', async () => {
    provider.on(() => jsonResponse({ text: 'x' }));
    expect(await transcribeOpenAi(cfg(), input)).toMatchObject({
      durationSeconds: null,
      usage: null,
    });
  });

  it('trims and normalises the text, and accepts an empty one', async () => {
    provider.on(() =>
      jsonResponse({ text: ' \n Halo   semua.\r\n\r\n\r\n\r\nLanjut\t ke  agenda \n' }),
    );
    expect((await transcribeOpenAi(cfg(), input)).text).toBe('Halo semua.\n\nLanjut ke agenda');
    expect(normaliseTranscript('  ')).toBe('');
  });

  it('treats an answer without a string text as bad_response', async () => {
    provider.on(() => jsonResponse({ nope: 1 }));
    expect((await failureOf(transcribeOpenAi(cfg(), input))).reason).toBe('bad_response');
  });
});

describe('transcribeOpenAi failures', () => {
  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [429, 'rate_limited'],
    [413, 'too_large'],
    [404, 'not_found'],
    [503, 'http_server'],
  ] as const)('maps HTTP %d to %s', async (status, reason) => {
    provider.on(() => jsonResponse({ error: 'secret provider body' }, status));
    const e = await failureOf(transcribeOpenAi(cfg(), input));
    expect(e.reason).toBe(reason);
    expect(e.httpStatus).toBe(status);
    expect(e.message).not.toContain('secret');
  });

  it('maps a slow provider to timeout using the per-call timeout', async () => {
    provider.on(
      (call) =>
        new Promise<Response>((_, reject) => {
          call.init.signal?.addEventListener('abort', () => {
            const err = new Error('timed out');
            err.name = 'TimeoutError';
            reject(err);
          });
        }),
    );
    const e = await failureOf(
      transcribeOpenAi(cfg({ timeoutMs: 60_000 }), { ...input, timeoutMs: 30 }),
    );
    expect(e.reason).toBe('timeout');
  });

  it('maps a transport error to network', async () => {
    provider.on(() => {
      throw new TypeError('connection refused');
    });
    expect((await failureOf(transcribeOpenAi(cfg(), input))).reason).toBe('network');
  });
});
