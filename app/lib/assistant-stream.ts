/**
 * Client for the assistant's streamed answer: a pure SSE parser plus the POST that opens the stream.
 * Event shapes come from the frozen contract in `server/assistant/assistant.dto.ts`.
 */
import type { AssistantSseEvent } from '@server/assistant/assistant.dto';
import { getActiveLocale } from '~/i18n/active';
import { NAMESPACES } from '~/i18n/registry';

export const ASSISTANT_MESSAGES_URL = '/api/app/assistant/messages';
const KNOWN_EVENTS = new Set(['meta', 'delta', 'links', 'done', 'error']);
const EVENT_SEPARATOR = /\r\n\r\n|\n\n/;

/** A non-streaming failure from an assistant endpoint (`{ error, code }` body plus HTTP status). */
export class AssistantRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly resetAt?: string;

  constructor(status: number, code: string, error: string, resetAt?: string) {
    super(error);
    this.name = 'AssistantRequestError';
    this.status = status;
    this.code = code;
    this.resetAt = resetAt;
  }
}

/** Turns one raw SSE block into a typed event, or null for comments, unknown events and bad JSON. */
function parseBlock(block: string): AssistantSseEvent | null {
  let name = 'message';
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line === '' || line.startsWith(':')) continue;
    const idx = line.indexOf(':');
    const field = idx === -1 ? line : line.slice(0, idx);
    let value = idx === -1 ? '' : line.slice(idx + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') name = value;
    else if (field === 'data') data.push(value);
  }
  if (!KNOWN_EVENTS.has(name) || data.length === 0) return null;
  try {
    return { event: name, data: JSON.parse(data.join('\n')) } as AssistantSseEvent;
  } catch {
    // Malformed payload from a misbehaving proxy: skip this event rather than kill the stream.
    return null;
  }
}

/** Reads an SSE byte stream and yields typed assistant events; stops cleanly when `signal` aborts. */
export async function* parseSseStream(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<AssistantSseEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const onAbort = () => {
    reader.cancel().catch(() => undefined); // already closed or errored: nothing left to cancel
  };
  if (signal?.aborted) onAbort();
  signal?.addEventListener('abort', onAbort, { once: true });
  let buffer = '';
  try {
    while (!signal?.aborted) {
      let chunk: Awaited<ReturnType<typeof reader.read>>;
      try {
        chunk = await reader.read();
      } catch (e) {
        if (signal?.aborted) return;
        throw e;
      }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      let m = EVENT_SEPARATOR.exec(buffer);
      while (m) {
        const ev = parseBlock(buffer.slice(0, m.index));
        buffer = buffer.slice(m.index + m[0].length);
        if (ev) yield ev;
        m = EVENT_SEPARATOR.exec(buffer);
      }
    }
    if (!signal?.aborted) {
      buffer += decoder.decode();
      const last = buffer.trim() ? parseBlock(buffer) : null;
      if (last) yield last;
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    if (signal?.aborted) onAbort();
    reader.releaseLock();
  }
}

/** Builds an `AssistantRequestError` from a failed response, reading the `{ error, code }` body. */
export async function toRequestError(res: Response): Promise<AssistantRequestError> {
  let body: { error?: string; code?: string; resetAt?: string } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    // Non-JSON body (proxy page, empty 5xx): fall back to the generic message below.
  }
  return new AssistantRequestError(
    res.status,
    body.code ?? 'REQUEST_FAILED',
    body.error ?? NAMESPACES.assistant[getActiveLocale()].requestFailed,
    body.resetAt,
  );
}

/** Sends a message and yields the answer's events; throws `AssistantRequestError` on 4xx/5xx or a non-stream reply. */
export async function* streamAssistantMessage(
  input: { conversationId?: string; text: string },
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): AsyncGenerator<AssistantSseEvent> {
  const res = await fetchImpl(ASSISTANT_MESSAGES_URL, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(input),
    signal,
  });
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || !type.includes('text/event-stream') || !res.body) {
    throw await toRequestError(res);
  }
  yield* parseSseStream(res.body, signal);
}
