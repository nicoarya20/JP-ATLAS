/**
 * Typed JSON calls to `/api/app/assistant` (status, conversations, messages, delete) over plain
 * `fetch`: the D2 routes are not in this tree, so there are no Eden types. Response field names
 * are provisional; each response has one `map*` function here so a rename is a one-file fix.
 */
import type { AssistantLink, AssistantStatus } from '@server/assistant/assistant.dto';
import { AssistantRequestError, toRequestError } from './assistant-stream';

const BASE = '/api/app/assistant';

export type AssistantConversation = { id: string; title: string; lastMessageAt: string };
export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status: string;
  /** Links the saved answer mentions; empty for user messages and older answers. */
  links: AssistantLink[];
  createdAt: string;
};
export type AssistantPage<T> = { items: T[]; nextCursor: string | null };

/** react-query keys for the assistant; `all` invalidates every assistant query. */
export const assistantKeys = {
  all: ['assistant'] as const,
  status: () => ['assistant', 'status'] as const,
  conversations: () => ['assistant', 'conversations'] as const,
  messages: (conversationId: string) => ['assistant', 'messages', conversationId] as const,
};

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
const cursor = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

function mapStatus(r: Raw): AssistantStatus {
  return {
    enabled: r.enabled === true,
    limit: Number(r.limit ?? 0),
    used: Number(r.used ?? 0),
    resetAt: str(r.resetAt),
  };
}

function mapConversation(r: Raw): AssistantConversation {
  return { id: str(r.id), title: str(r.title), lastMessageAt: str(r.lastMessageAt) };
}

/** Keeps only well-formed links of a saved message (a link is plain data from the server, shown as an anchor). */
function mapLinks(v: unknown): AssistantLink[] {
  return list(v).flatMap((l): AssistantLink[] => {
    const kind = l.kind === 'task' || l.kind === 'project' ? l.kind : null;
    return kind && str(l.id) && str(l.href).startsWith('/app/')
      ? [{ kind, id: str(l.id), label: str(l.label), href: str(l.href) }]
      : [];
  });
}

function mapMessage(r: Raw): AssistantMessage {
  return {
    id: str(r.id),
    role: r.role === 'user' ? 'user' : 'assistant',
    content: str(r.content),
    status: str(r.status),
    links: mapLinks(r.links),
    createdAt: str(r.createdAt),
  };
}

/** Sends one request; throws `AssistantRequestError` (with the server's Indonesian message) when not ok. */
async function request(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${BASE}${path}`, { credentials: 'same-origin', ...init });
  if (!res.ok) throw await toRequestError(res);
  return res;
}

function withCursor(path: string, c?: string | null): string {
  return c ? `${path}?cursor=${encodeURIComponent(c)}` : path;
}

/** Reads whether the assistant is on and today's message usage. */
export async function getAssistantStatus(): Promise<AssistantStatus> {
  const res = await request('/status');
  return mapStatus((await res.json()) as Raw);
}

/** Lists the user's conversations, newest first, one page per cursor. */
export async function listConversations(
  c?: string | null,
): Promise<AssistantPage<AssistantConversation>> {
  const body = (await (await request(withCursor('/conversations', c))).json()) as Raw;
  return { items: list(body.items).map(mapConversation), nextCursor: cursor(body.nextCursor) };
}

/** Lists the messages of one conversation, one page per cursor. */
export async function listMessages(
  id: string,
  c?: string | null,
): Promise<AssistantPage<AssistantMessage>> {
  const path = withCursor(`/conversations/${encodeURIComponent(id)}/messages`, c);
  const body = (await (await request(path)).json()) as Raw;
  return { items: list(body.items).map(mapMessage), nextCursor: cursor(body.nextCursor) };
}

/** Deletes a conversation permanently. */
export async function deleteConversation(id: string): Promise<void> {
  await request(`/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export { AssistantRequestError };
