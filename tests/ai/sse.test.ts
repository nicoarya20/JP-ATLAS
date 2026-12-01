import { describe, expect, it } from 'bun:test';
import { sseData } from '../../server/ai/adapters/sse';

function bodyOf(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch));
      c.close();
    },
  });
}

async function collect(chunks: string[]): Promise<string[]> {
  const out: string[] = [];
  for await (const d of sseData(bodyOf(chunks))) out.push(d);
  return out;
}

describe('sseData', () => {
  it('yields data payloads per event', async () => {
    expect(await collect(['data: a\n\ndata: b\n\n'])).toEqual(['a', 'b']);
  });
  it('handles events split across chunk boundaries', async () => {
    expect(await collect(['da', 'ta: he', 'llo\n', '\ndata: x\n\n'])).toEqual(['hello', 'x']);
  });
  it('handles CRLF, including a CRLF split between chunks', async () => {
    expect(await collect(['data: a\r\n\r\ndata: b\r', '\n\r\n'])).toEqual(['a', 'b']);
  });
  it('ignores comments and other fields', async () => {
    expect(await collect([': ping\n\nevent: x\ndata: ok\n\n'])).toEqual(['ok']);
  });
  it('joins multi-line data with a newline', async () => {
    expect(await collect(['data: l1\ndata: l2\n\n'])).toEqual(['l1\nl2']);
  });
  it('stops at [DONE]', async () => {
    expect(await collect(['data: a\n\ndata: [DONE]\n\ndata: late\n\n'])).toEqual(['a']);
  });
  it('flushes a final event without a trailing blank line', async () => {
    expect(await collect(['data: tail'])).toEqual(['tail']);
  });
});
