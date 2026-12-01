import { describe, expect, test } from 'bun:test';
import {
  AssistantRequestError,
  parseSseStream,
  streamAssistantMessage,
} from '../app/lib/assistant-stream';
import type { AssistantSseEvent } from '../server/assistant/assistant.dto';

const enc = new TextEncoder();

function streamOf(chunks: Uint8Array[], onCancel?: () => void): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (i < chunks.length) c.enqueue(chunks[i++]);
      else c.close();
    },
    cancel() {
      onCancel?.();
    },
  });
}

async function collect(gen: AsyncGenerator<AssistantSseEvent>) {
  const out: AssistantSseEvent[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

describe('parseSseStream', () => {
  test('handles an event split across chunks, even mid-JSON', async () => {
    const full = sse('delta', { text: 'halo dunia' });
    const cut = full.indexOf('dunia') + 2;
    const body = streamOf([enc.encode(full.slice(0, cut)), enc.encode(full.slice(cut))]);
    expect(await collect(parseSseStream(body))).toEqual([
      { event: 'delta', data: { text: 'halo dunia' } },
    ]);
  });

  test('handles a multibyte character split between chunks', async () => {
    const bytes = enc.encode(sse('delta', { text: 'sudah €5' }));
    const euro = bytes.indexOf(0xe2);
    const body = streamOf([bytes.slice(0, euro + 1), bytes.slice(euro + 1)]);
    expect(await collect(parseSseStream(body))).toEqual([
      { event: 'delta', data: { text: 'sudah €5' } },
    ]);
  });

  test('yields several events from one chunk, in order', async () => {
    const text =
      sse('meta', { conversationId: 'c1', turnId: 't1' }) +
      sse('delta', { text: 'a' }) +
      sse('links', [{ kind: 'task', id: '1', label: 'T', href: '/app/tasks/1' }]) +
      sse('done', {});
    const events = await collect(parseSseStream(streamOf([enc.encode(text)])));
    expect(events.map((e) => e.event)).toEqual(['meta', 'delta', 'links', 'done']);
  });

  test('supports CRLF separators, comments, multi-line data and ignores unknown events', async () => {
    const text =
      ': ping\r\n\r\n' +
      'event: mystery\r\ndata: {}\r\n\r\n' +
      'event: delta\r\ndata: {"text":\r\ndata: "x"}\r\n\r\n';
    const events = await collect(parseSseStream(streamOf([enc.encode(text)])));
    expect(events).toEqual([{ event: 'delta', data: { text: 'x' } }]);
  });

  test('passes an error event through', async () => {
    const body = streamOf([
      enc.encode(sse('error', { code: 'AI_EMPTY_ANSWER', error: 'Kosong.' })),
    ]);
    expect(await collect(parseSseStream(body))).toEqual([
      { event: 'error', data: { code: 'AI_EMPTY_ANSWER', error: 'Kosong.' } },
    ]);
  });

  test('stops cleanly on abort and cancels the reader', async () => {
    let cancelled = false;
    const ac = new AbortController();
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(sse('delta', { text: 'satu' })));
      },
      cancel() {
        cancelled = true;
      },
    });
    const got: AssistantSseEvent[] = [];
    for await (const e of parseSseStream(body, ac.signal)) {
      got.push(e);
      ac.abort();
    }
    expect(got).toHaveLength(1);
    expect(cancelled).toBe(true);
    expect(body.locked).toBe(false);
  });
});

describe('streamAssistantMessage', () => {
  const sseResponse = (text: string) =>
    new Response(streamOf([enc.encode(text)]), {
      headers: { 'content-type': 'text/event-stream' },
    });

  test('POSTs JSON to the messages endpoint and yields events', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return sseResponse(sse('done', {}));
    }) as unknown as typeof fetch;
    const events = await collect(
      streamAssistantMessage({ conversationId: 'c1', text: 'hai' }, undefined, fetchImpl),
    );
    expect(events).toEqual([{ event: 'done', data: {} }]);
    expect(seen?.url).toBe('/api/app/assistant/messages');
    expect(seen?.init.method).toBe('POST');
    expect(seen?.init.credentials).toBe('same-origin');
    expect(JSON.parse(String(seen?.init.body))).toEqual({ conversationId: 'c1', text: 'hai' });
  });

  test('throws a typed error for a JSON 400', async () => {
    const fetchImpl = (async () =>
      Response.json(
        { error: 'Pesan kosong.', code: 'BAD_REQUEST' },
        { status: 400 },
      )) as unknown as typeof fetch;
    const err = await collect(streamAssistantMessage({ text: '' }, undefined, fetchImpl)).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(AssistantRequestError);
    expect(err).toMatchObject({ status: 400, code: 'BAD_REQUEST', message: 'Pesan kosong.' });
  });

  test('keeps resetAt from a 403 AI_QUOTA_EXCEEDED', async () => {
    const resetAt = '2026-12-02T00:00:00.000Z';
    const fetchImpl = (async () =>
      Response.json(
        { error: 'Batas harian habis.', code: 'AI_QUOTA_EXCEEDED', resetAt },
        { status: 403 },
      )) as unknown as typeof fetch;
    const err = await collect(streamAssistantMessage({ text: 'x' }, undefined, fetchImpl)).catch(
      (e) => e,
    );
    expect(err).toMatchObject({ status: 403, code: 'AI_QUOTA_EXCEEDED', resetAt });
  });

  test('throws when an ok response is not an event stream', async () => {
    const fetchImpl = (async () =>
      Response.json({ error: 'Salah.', code: 'WRONG' })) as unknown as typeof fetch;
    const err = await collect(streamAssistantMessage({ text: 'x' }, undefined, fetchImpl)).catch(
      (e) => e,
    );
    expect(err).toMatchObject({ code: 'WRONG', message: 'Salah.' });
  });
});
