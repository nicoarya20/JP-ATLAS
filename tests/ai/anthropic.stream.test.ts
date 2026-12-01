import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { streamAnthropicChat } from '../../server/ai/adapters/anthropic.stream';
import type { StreamEvent } from '../../server/ai/ai.stream.types';
import { AiUnavailableError } from '../../server/ai/ai.types';

const CFG = {
  apiKey: 'test-only-key', // test-only
  baseUrl: 'https://api.anthropic.test', // test-only
  model: 'm',
  maxTokens: 100,
  timeoutMs: 5000,
  auth: 'x-api-key',
} as never;
const REQ = { system: 's', messages: [{ role: 'user' as const, content: 'hi' }] };

const ev = (o: object) => `event: x\ndata: ${JSON.stringify(o)}\n\n`;
const body = (events: object[]) => new Response(events.map(ev).join(''), { status: 200 });
const start = { type: 'message_start', message: { usage: { input_tokens: 7, output_tokens: 1 } } };
const textDelta = (text: string) => ({
  type: 'content_block_delta',
  delta: { type: 'text_delta', text },
});
const stopDelta = (reason: string) => ({
  type: 'message_delta',
  delta: { stop_reason: reason },
  usage: { output_tokens: 5 },
});

async function run(): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const e of streamAnthropicChat(CFG, REQ)) out.push(e);
  return out;
}

let spy: ReturnType<typeof spyOn> | null = null;
afterEach(() => spy?.mockRestore());

describe('streamAnthropicChat', () => {
  it('yields deltas, usage, then done', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(
      body([
        start,
        textDelta('Ha'),
        textDelta('lo'),
        stopDelta('end_turn'),
        { type: 'message_stop' },
      ]),
    );
    expect(await run()).toEqual([
      { type: 'delta', text: 'Ha' },
      { type: 'delta', text: 'lo' },
      { type: 'usage', usage: { inputTokens: 7, outputTokens: 5 } },
      { type: 'done', finish: 'stop' },
    ]);
  });

  it('maps max_tokens to length', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(
      body([start, textDelta('x'), stopDelta('max_tokens'), { type: 'message_stop' }]),
    );
    const out = await run();
    expect(out[out.length - 1]).toEqual({ type: 'done', finish: 'length' });
  });

  it('sends stream:true with the key header', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(body([start, stopDelta('end_turn')]));
    await run();
    const init = spy.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body)).stream).toBe(true);
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('test-only-key');
  });

  it('throws AiUnavailableError on a mid-stream error event', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(
      body([start, textDelta('a'), { type: 'error', error: { type: 'overloaded_error' } }]),
    );
    await expect(run()).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('throws AiUnavailableError when the request fails', async () => {
    spy = spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('boom'));
    await expect(run()).rejects.toMatchObject({ reason: 'network' });
  });
});
