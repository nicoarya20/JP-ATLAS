import type { ToolCall } from '../ai/ai.types';
import { ASSISTANT_TOOL_DEFS, type AssistantToolCall, parseToolCall } from './assistant.tools.defs';

/** Most tool calls one plan may run; extra proposals are dropped. */
export const PLAN_CALLS_MAX = 4;

/** Name of the forced tool the model answers through in step one. */
export const PLAN_TOOL_NAME = 'plan_data_tools';

const PLAN_SYSTEM = [
  'Kamu perencana data untuk asisten manajemen proyek.',
  'Pilih alat baca-saja yang perlu dijalankan untuk menjawab pertanyaan pengguna, beserta argumennya.',
  `Pilih paling banyak ${PLAN_CALLS_MAX} alat. Jika pertanyaan tidak butuh data, kembalikan daftar kosong.`,
  'Jangan menjawab pertanyaan; hanya pilih alat.',
].join('\n');

/** Builds the non-streaming forced tool call that asks the model which data tools to run. */
export function buildPlanCall(question: string): ToolCall {
  return {
    system: PLAN_SYSTEM,
    user: question,
    tool: {
      name: PLAN_TOOL_NAME,
      description: 'Daftar alat data yang dijalankan sebelum menjawab.',
      input_schema: {
        type: 'object',
        properties: {
          calls: {
            type: 'array',
            maxItems: PLAN_CALLS_MAX,
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', enum: ASSISTANT_TOOL_DEFS.map((t) => t.name) },
                args: { type: 'object' },
              },
              required: ['name'],
            },
          },
        },
        required: ['calls'],
      },
    },
  };
}

/** Validates the model's tool output into a call list: invalid entries are dropped, the rest capped. */
export function parsePlan(output: unknown): AssistantToolCall[] {
  if (typeof output !== 'object' || output === null) return [];
  const raw = (output as { calls?: unknown }).calls;
  if (!Array.isArray(raw)) return [];
  const calls: AssistantToolCall[] = [];
  for (const item of raw) {
    const call = parseToolCall(item);
    if (call) calls.push(call);
    if (calls.length >= PLAN_CALLS_MAX) break;
  }
  return calls;
}
