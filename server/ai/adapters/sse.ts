/** Minimal Server-Sent Events reader for provider streams: yields the `data:` payload of each event. */

/** Marker the OpenAI-compatible APIs send as the last data payload. */
export const SSE_DONE = '[DONE]';

const LINE_BREAK = /\r\n|\n|\r/;

/**
 * Async iterator over the `data` payloads of an SSE body. Handles chunk boundaries, CRLF/CR/LF,
 * comment lines, multi-line data (joined with `\n`) and stops at `[DONE]`. Releases the reader on exit.
 */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let data: string[] = [];
  const flush = (): string | null => {
    if (data.length === 0) return null;
    const joined = data.join('\n');
    data = [];
    return joined;
  };
  const feed = (line: string): string | null => {
    if (line === '') return flush();
    if (line.startsWith(':')) return null;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    if (field !== 'data') return null;
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    data.push(value);
    return null;
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      // A trailing CR may be the first half of a CRLF split across chunks; hold it for the next read.
      let held = '';
      if (!done && buffer.endsWith('\r')) {
        buffer = buffer.slice(0, -1);
        held = '\r';
      }
      const lines = buffer.split(LINE_BREAK);
      buffer = (done ? '' : (lines.pop() ?? '')) + held;
      for (const line of lines) {
        const event = feed(line);
        if (event === SSE_DONE) return;
        if (event !== null) yield event;
      }
      if (done) {
        const last = flush();
        if (last !== null && last !== SSE_DONE) yield last;
        return;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
