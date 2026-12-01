import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { streamOpenAiChat } from '../../server/ai/adapters/openai.stream';
import { AiUnavailableError } from '../../server/ai/ai.types';
import type { StreamEvent } from '../../server/ai/ai.stream.types';

const CFG = {
  apiKey: 'test-only-key', // test-only
  baseUrl: 'https://gateway.test/v1', // test-only
  model: 'm',
  maxTokens: 100,
  timeoutMs: 5000,
  auth: 'bearer',
} as never;
const REQ = { system: 's', messages: [{ role: 'user' as const, content: 'hi' }] };

function sse(events: string[], status = 200): Response {
  return new Response(events.map((e) => `data: ${e}\n\n`).join(''), { status });
}
const delta = (t: string, finish: string | null = null) =>
  JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: finish }] });

async function run(): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const e of streamOpenAiChat(CFG, REQ)) out.push(e);
  return out;
}

let spy: ReturnType<typeof spyOn> | null = null;
afterEach(() => spy?.mockRestore());

describe('streamOpenAiChat', () => {
  it('yields deltas, usage, then done', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(
      sse([
        delta('Ha'),
        delta('lo', 'stop'),
        JSON.stringify({ choices: [], usage: { prompt_tokens: 3, completion_tokens: 2 } }),
        '[DONE]',
      ]),
    );
    expect(await run()).toEqual([
      { type: 'delta', text: 'Ha' },
      { type: 'delta', text: 'lo' },
      { type: 'usage', usage: { inputTokens: 3, outputTokens: 2 } },
      { type: 'done', finish: 'stop' },
    ]);
    const body = JSON.parse((spy.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body.stream).toBe(true);
    expect(body.stream_options).toEqual({ include_usage: true });
  });

  it('maps finish_reason length to finish length', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(sse([delta('x', 'length'), '[DONE]']));
    const events = await run();
    expect(events.at(-1)).toEqual({ type: 'done', finish: 'length' });
    expect(events.at(-2)).toEqual({ type: 'usage', usage: null });
  });

  it('throws AiUnavailableError on a mid-stream failure', async () => {
    const enc = new TextEncoder();
    const body = new ReadableStream({
      start(c) {
        c.enqueue(enc.encode(`data: ${delta('a')}\n\n`));
        c.error(new Error('socket reset'));
      },
    });
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body));
    const seen: StreamEvent[] = [];
    let err: unknown;
    try {
      for await (const e of streamOpenAiChat(CFG, REQ)) seen.push(e);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect((err as AiUnavailableError).reason).toBe('network');
    expect(seen.some((e) => e.type === 'done')).toBe(false);
  });

  it('classifies a non-2xx status', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('x', { status: 429 }));
    await expect(run()).rejects.toMatchObject({ reason: 'rate_limited' });
  });

  it('retries once without stream_options when the gateway rejects it', async () => {
    spy = spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('unknown field stream_options', { status: 400 }))
      .mockResolvedValueOnce(sse([delta('ok', 'stop'), '[DONE]']));
    const events = await run();
    expect(spy.mock.calls.length).toBe(2);
    const retry = JSON.parse((spy.mock.calls[1]?.[1] as RequestInit).body as string);
    expect('stream_options' in retry).toBe(false);
    expect(events).toEqual([
      { type: 'delta', text: 'ok' },
      { type: 'usage', usage: null },
      { type: 'done', finish: 'stop' },
    ]);
  });
});
