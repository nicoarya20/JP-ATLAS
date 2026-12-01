import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { streamChat } from '../../server/ai/ai.stream';
import type { StreamEvent } from '../../server/ai/ai.stream.types';
import { AiUnavailableError } from '../../server/ai/ai.types';

const base = {
  apiKey: 'test-only-key', // test-only
  baseUrl: 'https://gateway.test', // test-only
  model: 'm',
  maxTokens: 100,
  timeoutMs: 5000,
  auth: 'bearer',
};
const REQ = { system: 's', messages: [{ role: 'user' as const, content: 'hi' }] };

async function run(adapter: string): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const e of streamChat({ ...base, adapter } as never, REQ, {})) out.push(e);
  return out;
}

let spy: ReturnType<typeof spyOn> | null = null;
afterEach(() => spy?.mockRestore());

describe('streamChat dispatch', () => {
  it('routes openai_chat to the chat completions endpoint', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('data: [DONE]\n\n', { status: 200 }),
    );
    const out = await run('openai_chat');
    expect(String(spy.mock.calls[0][0])).toContain('chat/completions');
    expect(out[out.length - 1]).toEqual({ type: 'done', finish: 'stop' });
  });

  it('routes anthropic_messages to the messages endpoint', async () => {
    spy = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 200 }));
    await run('anthropic_messages');
    expect(String(spy.mock.calls[0][0])).toContain('/messages');
  });

  it('throws AiUnavailableError for an unknown adapter', async () => {
    spy = spyOn(globalThis, 'fetch');
    await expect(run('toString')).rejects.toBeInstanceOf(AiUnavailableError);
    expect(spy).not.toHaveBeenCalled();
  });
});
