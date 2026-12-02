/** AssemblyAI speaker separation: upload, create, poll, speaker mapping, failures and the connection ping. */
import { describe, expect, it, spyOn } from 'bun:test';
import {
  AssemblyAiTranscriptError,
  diarizeAssemblyAi,
  mapUtterances,
  pingAssemblyAi,
} from '../../server/ai/adapters/assemblyai.adapter';
import { endpointUrl } from '../../server/ai/ai.endpoint';
import { AiUnavailableError, type CallConfig } from '../../server/ai/ai.types';
import { logger } from '../../server/logger';
import { installProviderStub, jsonResponse, type ProviderCall } from '../support/ai';

const KEY = 'aai-test-key-not-real'; // test-only
const BASE = 'https://aai.example.test/'; // test-only
const cfg = (over: Partial<CallConfig> = {}): CallConfig => ({
  provider: 'anthropic',
  keyRecognized: true,
  auth: 'bearer',
  apiKey: KEY,
  baseUrl: BASE,
  model: 'assemblyai-stt-3-7',
  timeoutMs: 1_000,
  maxTokens: 1,
  adapter: 'assemblyai_transcription',
  ...over,
});
const audio = new Blob([new Uint8Array([0x49, 0x44, 0x33, 1, 2, 3])], { type: 'audio/mpeg' });
const fast = { pollIntervalMs: 1, maxWaitMs: 2_000 };

const done = {
  id: 'tr_1',
  status: 'completed',
  audio_duration: 61.4,
  language_code: 'id',
  utterances: [
    { speaker: 'B', start: 0, end: 1200, text: ' Halo semua. ' },
    { speaker: 'A', start: 1300, end: 2500, text: 'Selamat pagi.' },
    { speaker: 'B', start: 2600, end: 4000, text: 'Kita mulai.' },
    { speaker: 'C', start: 4100, end: 5000, text: '   ' },
  ],
};

const provider = installProviderStub();

/** Scripts upload -> create -> `polls` (last repeats); DELETE answers `deleteStatus`. */
function script(polls: unknown[], deleteStatus = 200) {
  let poll = 0;
  provider.on((call: ProviderCall) => {
    if (call.init.method === 'DELETE') return jsonResponse({ id: 'tr_1' }, deleteStatus);
    if (call.url.endsWith('/v2/upload'))
      return jsonResponse({ upload_url: 'https://cdn.test/u/1' });
    if (call.init.method === 'POST') return jsonResponse({ id: 'tr_1', status: 'queued' });
    const body = polls[Math.min(poll, polls.length - 1)];
    poll += 1;
    return jsonResponse(body);
  });
}

async function failureOf(p: Promise<unknown>): Promise<AiUnavailableError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AiUnavailableError);
    return e as AiUnavailableError;
  }
  throw new Error('expected AiUnavailableError');
}

describe('diarizeAssemblyAi', () => {
  it('uploads, creates with speaker_labels and polls until completed', async () => {
    script([{ status: 'queued' }, { status: 'processing' }, done]);
    const r = await diarizeAssemblyAi(cfg(), { audio }, fast);

    const [up, create, ...rest] = provider.calls;
    const polls = rest.filter((c) => c.init.method === 'GET');
    expect(up?.url).toBe('https://aai.example.test/v2/upload');
    expect(up?.init.method).toBe('POST');
    expect(up?.init.headers).toEqual({
      authorization: KEY,
      'content-type': 'application/octet-stream',
    });
    expect(up?.init.body).toBe(audio);
    expect(create?.url).toBe('https://aai.example.test/v2/transcript');
    expect(create?.body).toEqual({
      audio_url: 'https://cdn.test/u/1',
      speech_models: ['assemblyai-stt-3-7'],
      speaker_labels: true,
      language_detection: true,
    });
    expect(polls).toHaveLength(3);
    expect(polls[0]?.url).toBe('https://aai.example.test/v2/transcript/tr_1');
    expect(polls[0]?.init.method).toBe('GET');
    expect(r).toEqual({
      speakerCount: 2,
      durationSeconds: 61,
      language: 'id',
      utterances: [
        { speaker: 1, startMs: 0, endMs: 1200, text: 'Halo semua.' },
        { speaker: 2, startMs: 1300, endMs: 2500, text: 'Selamat pagi.' },
        { speaker: 1, startMs: 2600, endMs: 4000, text: 'Kita mulai.' },
      ],
    });
  });

  it('sends language_code instead of detection when a language is given', async () => {
    script([done]);
    await diarizeAssemblyAi(cfg(), { audio, language: 'en' }, fast);
    expect(provider.calls[1]?.body).toMatchObject({ language_code: 'en' });
    expect(provider.calls[1]?.body.language_detection).toBeUndefined();
  });

  it('throws AssemblyAiTranscriptError with the provider sentence on status error', async () => {
    script([{ status: 'processing' }, { status: 'error', error: 'File does not contain audio.' }]);
    const e = await failureOf(diarizeAssemblyAi(cfg(), { audio }, fast));
    expect(e).toBeInstanceOf(AssemblyAiTranscriptError);
    expect((e as AssemblyAiTranscriptError).providerError).toBe('File does not contain audio.');
    expect(e.message).not.toContain(KEY);
  });

  it('gives up with timeout once the total wait is spent', async () => {
    script([{ status: 'processing' }]);
    const e = await failureOf(
      diarizeAssemblyAi(cfg(), { audio }, { pollIntervalMs: 5, maxWaitMs: 40 }),
    );
    expect(e.reason).toBe('timeout');
    expect(provider.calls.length).toBeGreaterThan(2);
  });

  it('classifies a refused upload by its HTTP status and stops there', async () => {
    provider.http(401, { error: 'Authentication error' });
    const e = await failureOf(diarizeAssemblyAi(cfg(), { audio }, fast));
    expect(e.reason).toBe('auth');
    expect(e.httpStatus).toBe(401);
    expect(e.message).not.toContain(KEY);
    expect(provider.calls).toHaveLength(1);
  });

  it('treats an answer without upload_url or id as bad_response', async () => {
    provider.on(() => jsonResponse({}));
    expect((await failureOf(diarizeAssemblyAi(cfg(), { audio }, fast))).reason).toBe(
      'bad_response',
    );
  });

  it('turns a transport failure into network', async () => {
    provider.on(() => {
      throw new TypeError('fetch failed');
    });
    expect((await failureOf(diarizeAssemblyAi(cfg(), { audio }, fast))).reason).toBe('network');
  });
});

describe('clean-up at AssemblyAI', () => {
  const deletes = () => provider.calls.filter((c) => c.init.method === 'DELETE');

  it('deletes the transcript (and so the upload) after reading the result', async () => {
    script([done]);
    await diarizeAssemblyAi(cfg(), { audio }, fast);
    expect(deletes().map((c) => c.url)).toEqual(['https://aai.example.test/v2/transcript/tr_1']);
    expect(deletes()[0]?.init.headers).toEqual({ authorization: KEY });
    expect(provider.calls.at(-1)?.init.method).toBe('DELETE');
  });

  it('deletes on give-up and on a failed job too', async () => {
    script([{ status: 'processing' }]);
    await failureOf(diarizeAssemblyAi(cfg(), { audio }, { pollIntervalMs: 5, maxWaitMs: 40 }));
    expect(deletes()).toHaveLength(1);
    provider.calls.length = 0;
    script([{ status: 'error', error: 'bad audio' }]);
    await failureOf(diarizeAssemblyAi(cfg(), { audio }, fast));
    expect(deletes()).toHaveLength(1);
  });

  it('sends no DELETE when no transcript was created', async () => {
    provider.http(401);
    await failureOf(diarizeAssemblyAi(cfg(), { audio }, fast));
    expect(deletes()).toHaveLength(0);
  });

  it('a refused DELETE is logged with its status only and the result still comes back', async () => {
    const warn = spyOn(logger, 'warn').mockImplementation((() => {}) as never);
    try {
      script([done], 500);
      const r = await diarizeAssemblyAi(cfg(), { audio }, fast);
      expect(r.speakerCount).toBe(2);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toEqual({ httpStatus: 500 });
      expect(JSON.stringify(warn.mock.calls)).not.toContain(KEY);
    } finally {
      warn.mockRestore();
    }
  });
});

describe('mapUtterances', () => {
  it('numbers speakers from 1 in order of first appearance and drops empty text', () => {
    const r = mapUtterances([
      { speaker: 'C', start: 10, end: 20, text: 'satu' },
      { speaker: 'A', start: 30, end: 40, text: 'dua' },
      { speaker: 'C', start: 50, end: 60, text: 'tiga' },
      { speaker: 'B', start: 70, end: 80, text: '' },
      { speaker: 'D', start: -5, end: 'x', text: 'empat' },
    ]);
    expect(r.speakerCount).toBe(3);
    expect(r.utterances.map((u) => u.speaker)).toEqual([1, 2, 1, 3]);
    expect(r.utterances[3]).toEqual({ speaker: 3, startMs: 0, endMs: 0, text: 'empat' });
  });
});

describe('pingAssemblyAi and the endpoint label', () => {
  it('lists one transcript with the raw key header', async () => {
    provider.on(() => jsonResponse({ transcripts: [] }));
    await pingAssemblyAi(cfg(), 500);
    expect(provider.calls[0]?.url).toBe('https://aai.example.test/v2/transcript?limit=1');
    expect(provider.calls[0]?.init.headers).toEqual({ authorization: KEY });
  });

  it('reports a rejected key as auth', async () => {
    provider.http(401);
    expect((await failureOf(pingAssemblyAi(cfg(), 500))).reason).toBe('auth');
  });

  it('shows the transcript URL in the settings form', () => {
    expect(endpointUrl('assemblyai_transcription', 'https://api.assemblyai.com/')).toBe(
      'https://api.assemblyai.com/v2/transcript',
    );
  });
});
