import type { ChatMessage, ChatRequest } from '../ai/ai.stream.types';
import type { Locale } from '../locale';
import { buildRules } from './assistant.rules';

/** Most previous messages (user + assistant) sent along with the new question. */
export const HISTORY_MAX_MESSAGES = 6;

/** Longest serialized DATA section, in characters; the rest is cut with a marker. */
export const FACTS_MAX_CHARS = 12000;

/** Longest user name put in the prompt, in characters. */
export const CONTEXT_NAME_MAX = 80;

/** Shown instead of DATA when no tool ran: the model must not read it as "nothing exists". */
export const NO_TOOL_DATA =
  '(tidak ada alat data yang dijalankan untuk pertanyaan ini; ini bukan berarti datanya kosong)';

/** One tool's result as plain facts: a title, an optional one-line `note` explaining its fields, and rows that carry their ids. */
export type AssistantFactSet = { tool: string; note?: string; rows: Record<string, unknown>[] };

/** Who asks and when: the server's own "today" (never the browser's) and the user's display name and id. */
export type AssistantContext = {
  /** `YYYY-MM-DD` in the team zone. */
  today: string;
  /** Long date label with the weekday, e.g. "Jumat, 4 Desember 2026". */
  dateLabel: string;
  timeZone: string;
  userName: string;
  userId: string;
};

/** The KONTEKS block of the system prompt; the name is one short line so it cannot carry instructions. */
export function buildContextBlock(c: AssistantContext): string {
  const name = [
    ...c.userName
      .replace(/\s+/g, ' ')
      .replace(/\[\[|\]\]|["\\]/g, '')
      .trim(),
  ]
    .slice(0, CONTEXT_NAME_MAX)
    .join('');
  return [
    'KONTEKS:',
    `- Hari ini: ${c.dateLabel} (${c.today}), zona waktu ${c.timeZone}.`,
    `- Pengguna: id=${c.userId}, nama="${name}". "Saya"/"aku" dalam pertanyaan berarti dia.`,
  ].join('\n');
}

/** Serializes fact sets compactly (one JSON line per row, ids included) and caps the total size. */
export function serializeFacts(sets: AssistantFactSet[]): string {
  if (sets.length === 0) return NO_TOOL_DATA;
  const text = sets
    .map(
      (s) =>
        `# ${s.tool}\n${s.note ? `(${s.note})\n` : ''}${s.rows.length ? s.rows.map((r) => JSON.stringify(r)).join('\n') : '(kosong)'}`,
    )
    .join('\n');
  return text.length > FACTS_MAX_CHARS ? `${text.slice(0, FACTS_MAX_CHARS)}\n(dipotong)` : text;
}

/** Builds the streamed-answer request: rules(tone) + KONTEKS + DATA as the system prompt, short history, then the question. */
export function buildAnswerRequest(args: {
  tone?: string | null;
  facts: AssistantFactSet[];
  history: ChatMessage[];
  question: string;
  context?: AssistantContext;
  /** The reader's language: the model is told to answer in it. */
  locale?: Locale;
}): ChatRequest {
  const context = args.context ? `\n\n${buildContextBlock(args.context)}` : '';
  const system = `${buildRules(args.tone, args.locale)}${context}\n\nDATA (satu-satunya sumber fakta):\n${serializeFacts(args.facts)}`;
  const history = args.history.slice(-HISTORY_MAX_MESSAGES);
  return { system, messages: [...history, { role: 'user', content: args.question }] };
}
