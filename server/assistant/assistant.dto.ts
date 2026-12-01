/**
 * Frozen SSE contract of the assistant (F0), shared by the server (D1/D2) and the client parser (D3).
 * Must stay importable from `app/`: no server-only imports here.
 */

/** Longest message a user may send, in characters. */
export const ASSISTANT_MAX_TEXT = 2000;

/** A link to an item the answer mentions; only ids present in the facts are kept. */
export type AssistantLink = { kind: 'task' | 'project'; id: string; label: string; href: string };

/** One server-sent event of a streamed answer, in order: meta, delta*, links?, then done or error. */
export type AssistantSseEvent =
  | { event: 'meta'; data: { conversationId: string; turnId: string } }
  | { event: 'delta'; data: { text: string } }
  | { event: 'links'; data: AssistantLink[] }
  | { event: 'done'; data: Record<string, never> }
  | { event: 'error'; data: { code: string; error: string } };

/** Whether the assistant is on and how much of today's message limit is used. */
export type AssistantStatus = { enabled: boolean; limit: number; used: number; resetAt: string };

/** Serializes one event in SSE wire format (`event: x\ndata: <json>\n\n`). */
export function formatSse(e: AssistantSseEvent): string {
  return `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`;
}
