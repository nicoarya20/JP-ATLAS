import type { ChatMessage, ChatRequest } from '../ai/ai.stream.types';
import type { Locale } from '../locale';
import { buildRules } from './assistant.rules';

/** Most previous messages (user + assistant) sent along with the new question. */
export const HISTORY_MAX_MESSAGES = 6;

/** Longest serialized DATA section, in characters; the rest is cut with a marker. */
export const FACTS_MAX_CHARS = 12000;

/** One tool's result as plain facts: a title and rows that carry their ids. */
export type AssistantFactSet = { tool: string; rows: Record<string, unknown>[] };

/** Serializes fact sets compactly (one JSON line per row, ids included) and caps the total size. */
export function serializeFacts(sets: AssistantFactSet[]): string {
  if (sets.length === 0) return '(tidak ada data)';
  const text = sets
    .map(
      (s) =>
        `# ${s.tool}\n${s.rows.length ? s.rows.map((r) => JSON.stringify(r)).join('\n') : '(kosong)'}`,
    )
    .join('\n');
  return text.length > FACTS_MAX_CHARS ? `${text.slice(0, FACTS_MAX_CHARS)}\n(dipotong)` : text;
}

/** Builds the streamed-answer request: rules(tone) + DATA as the system prompt, short history, then the question. */
export function buildAnswerRequest(args: {
  tone?: string | null;
  facts: AssistantFactSet[];
  history: ChatMessage[];
  question: string;
  /** The reader's language: the model is told to answer in it. */
  locale?: Locale;
}): ChatRequest {
  const system = `${buildRules(args.tone, args.locale)}\n\nDATA (satu-satunya sumber fakta):\n${serializeFacts(args.facts)}`;
  const history = args.history.slice(-HISTORY_MAX_MESSAGES);
  return { system, messages: [...history, { role: 'user', content: args.question }] };
}
