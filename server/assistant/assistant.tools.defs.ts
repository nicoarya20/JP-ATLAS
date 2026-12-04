import { SCHEDULE_GROUPS, type ScheduleGroup } from '../metrics/schedule';
import { TASK_STATUSES, type TaskStatus } from '../pm/enums';

/** Most rows one assistant tool hands to the model. */
export const TOOL_ROWS_MAX = 20;

/** Longest free-text query or id accepted from the model, in characters. */
export const TOOL_ARG_MAX_CHARS = 200;

/** Names of the read-only data tools the planner may pick. */
export const ASSISTANT_TOOL_NAMES = [
  'my_tasks',
  'search_tasks',
  'project_summary',
  'events_this_week',
  'my_inbox',
] as const;
export type AssistantToolName = (typeof ASSISTANT_TOOL_NAMES)[number];

/** A validated tool call, one variant per tool. */
export type AssistantToolCall =
  | { name: 'my_tasks'; args: { status?: TaskStatus[]; due?: ScheduleGroup; projectId?: string } }
  | { name: 'search_tasks'; args: { q: string } }
  | { name: 'project_summary'; args: { projectId: string } }
  | { name: 'events_this_week'; args: Record<string, never> }
  | { name: 'my_inbox'; args: Record<string, never> };

/** Tool definitions in the shape a planner prompt (or provider tool list) can embed. */
export const ASSISTANT_TOOL_DEFS: {
  name: AssistantToolName;
  description: string;
  input_schema: unknown;
}[] = [
  {
    name: 'my_tasks',
    description:
      'Tugas milik pengguna (ditugaskan kepadanya, atau dibuatnya dan belum ada penanggung jawab), dapat disaring menurut status, tenggat, dan proyek. Tenggat "week" berarti hari ini sampai Minggu.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'array', items: { type: 'string', enum: [...TASK_STATUSES] } },
        due: { type: 'string', enum: [...SCHEDULE_GROUPS] },
        projectId: { type: 'string', maxLength: TOOL_ARG_MAX_CHARS },
      },
    },
  },
  {
    name: 'search_tasks',
    description: 'Cari tugas yang boleh dilihat pengguna menurut kata di judulnya.',
    input_schema: {
      type: 'object',
      properties: { q: { type: 'string', maxLength: TOOL_ARG_MAX_CHARS } },
      required: ['q'],
    },
  },
  {
    name: 'project_summary',
    description: 'Ringkasan satu proyek: status, progres, tugas, fase, dan tonggak.',
    input_schema: {
      type: 'object',
      properties: { projectId: { type: 'string', maxLength: TOOL_ARG_MAX_CHARS } },
      required: ['projectId'],
    },
  },
  {
    name: 'events_this_week',
    description: 'Acara pengguna pada pekan ini.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'my_inbox',
    description: 'Jumlah kartu kotak masuk pengguna (hanya hitungan).',
    input_schema: { type: 'object', properties: {} },
  },
];

/** Argument keys each tool owns; any other key a model sends with it is ignored. */
const ARG_KEYS: Record<AssistantToolName, string[]> = {
  my_tasks: ['status', 'due', 'projectId'],
  search_tasks: ['q'],
  project_summary: ['projectId'],
  events_this_week: [],
  my_inbox: [],
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const shortText = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' && v.length <= TOOL_ARG_MAX_CHARS ? v.trim() : null;

/** Validates one model-proposed call; null for an unknown tool, unknown args or bad values. */
export function parseToolCall(raw: unknown): AssistantToolCall | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') return null;
  const args = raw.args === undefined ? {} : raw.args;
  if (!isRecord(args)) return null;
  // The planner's `args` schema is the union of all tools, so a model may add a key of another tool: drop it.
  const own = ARG_KEYS[raw.name as AssistantToolName] ?? [];
  const mine = Object.fromEntries(Object.entries(args).filter(([k]) => own.includes(k)));
  switch (raw.name) {
    case 'my_tasks': {
      const out: { status?: TaskStatus[]; due?: ScheduleGroup; projectId?: string } = {};
      if (mine.status !== undefined) {
        const s = mine.status;
        if (!Array.isArray(s) || !s.every((x) => TASK_STATUSES.includes(x as TaskStatus)))
          return null;
        out.status = s as TaskStatus[];
      }
      if (mine.due !== undefined) {
        if (!SCHEDULE_GROUPS.includes(mine.due as ScheduleGroup)) return null;
        out.due = mine.due as ScheduleGroup;
      }
      if (mine.projectId !== undefined) {
        const projectId = shortText(mine.projectId);
        if (!projectId) return null;
        out.projectId = projectId;
      }
      return { name: 'my_tasks', args: out };
    }
    case 'search_tasks': {
      const q = shortText(mine.q);
      return q ? { name: 'search_tasks', args: { q } } : null;
    }
    case 'project_summary': {
      const projectId = shortText(mine.projectId);
      return projectId ? { name: 'project_summary', args: { projectId } } : null;
    }
    case 'events_this_week':
    case 'my_inbox':
      return { name: raw.name, args: {} };
    default:
      return null;
  }
}
