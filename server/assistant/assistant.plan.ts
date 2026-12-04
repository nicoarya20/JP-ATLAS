import type { ToolCall } from '../ai/ai.types';
import { type AssistantContext, buildContextBlock } from './assistant.prompt';
import { ASSISTANT_TOOL_DEFS, type AssistantToolCall, parseToolCall } from './assistant.tools.defs';

/** Most tool calls one plan may run; extra proposals are dropped. */
export const PLAN_CALLS_MAX = 4;

/** Name of the forced tool the model answers through in step one. */
export const PLAN_TOOL_NAME = 'plan_data_tools';

const PLAN_RULES = [
  'Kamu perencana data untuk asisten manajemen proyek.',
  'Pilih alat baca-saja yang perlu dijalankan untuk menjawab pertanyaan pengguna, beserta argumennya.',
  `Pilih paling banyak ${PLAN_CALLS_MAX} alat. Jika pertanyaan tidak butuh data, kembalikan daftar kosong.`,
  'Jangan menjawab pertanyaan; hanya pilih alat.',
  'Isi args dengan nilai persis dari skema alat; jangan mengarang argumen. Argumen yang tidak perlu dihilangkan.',
  'Pertanyaan tentang tugas pengguna sendiri ("tugas saya", "my tasks") memakai my_tasks.',
  'Penyaring waktu pada my_tasks: "hari ini"/"today" -> due="today"; "besok"/"tomorrow" -> due="tomorrow"; "minggu ini"/"pekan ini"/"this week" -> due="week" (sudah mencakup hari ini dan besok); "terlambat"/"overdue" -> due="overdue". Tanpa kata waktu, jangan isi due.',
  'Jika pengguna menyebut "belum selesai"/"aktif", isi status dengan semua status yang belum selesai.',
].join('\n');

/**
 * The tools as the planner sees them. It never sees project ids, so `projectId` is left out of every schema and
 * `project_summary` (which needs one) is not offered; the server still accepts both from a validated call.
 */
const PLANNER_DEFS = ASSISTANT_TOOL_DEFS.filter((t) => t.name !== 'project_summary').map((t) => {
  const schema = t.input_schema as { properties?: Record<string, unknown> };
  const { projectId: _hidden, ...properties } = schema.properties ?? {};
  return { ...t, input_schema: { ...schema, properties } };
});

/** The system text of the planner: rules, then the date/user context, then every tool with its schema. */
function planSystem(context?: AssistantContext): string {
  const tools = PLANNER_DEFS.map(
    (t) => `- ${t.name}: ${t.description}\n  args: ${JSON.stringify(t.input_schema)}`,
  ).join('\n');
  return [PLAN_RULES, context ? buildContextBlock(context) : '', `ALAT:\n${tools}`]
    .filter(Boolean)
    .join('\n\n');
}

/** Union of every tool's argument properties (with their enums), so one `args` schema shows them all. */
function mergedArgProperties(): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const t of PLANNER_DEFS) {
    const props = (t.input_schema as { properties?: Record<string, unknown> }).properties ?? {};
    Object.assign(merged, props);
  }
  return merged;
}

/**
 * Builds the non-streaming forced tool call that asks the model which data tools to run. One provider tool
 * (the same shape for the anthropic and openai adapters and for a folded system prompt) whose `calls[].name`
 * is the data tool and whose `args` lists every argument with its enum; each tool's description and schema
 * are also in the system text and the tool description.
 */
export function buildPlanCall(question: string, context?: AssistantContext): ToolCall {
  const catalog = PLANNER_DEFS.map((t) => `${t.name}: ${t.description}`).join(' | ');
  return {
    system: planSystem(context),
    user: question,
    tool: {
      name: PLAN_TOOL_NAME,
      description: `Daftar alat data yang dijalankan sebelum menjawab. Alat: ${catalog}`,
      input_schema: {
        type: 'object',
        properties: {
          calls: {
            type: 'array',
            maxItems: PLAN_CALLS_MAX,
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', enum: PLANNER_DEFS.map((t) => t.name) },
                args: { type: 'object', properties: mergedArgProperties() },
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
