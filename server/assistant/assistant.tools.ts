import type { Principal } from '../access/types';
import { listEvents } from '../event/events.query';
import { homeNow } from '../home/home.now';
import { weekStartDate } from '../home/home.week';
import { shiftDate } from '../metrics/dates';
import type { ScheduleGroup } from '../metrics/schedule';
import { inboxCounts } from '../notification/notification.query';
import { getProjectDetail } from '../project/project.query';
import { getProjectPlan } from '../project/project-plan.query';
import type { TaskListItem } from '../task/task.dto';
import { listTasks } from '../task/task.query';
import type { AssistantFact } from './assistant.links';
import type { AssistantFactSet } from './assistant.prompt';
import { type AssistantToolCall, TOOL_ROWS_MAX } from './assistant.tools.defs';

export * from './assistant.tools.defs';

/** Days from Monday to Sunday: the week the events tool reads. */
const WEEK_LAST_OFFSET = 6;

/** What the tools produced: rows for the prompt, facts for link resolving, soft failures. */
export type AssistantToolRun = {
  sets: AssistantFactSet[];
  facts: AssistantFact[];
  errors: { tool: string; message: string }[];
};

type Clock = { now: Date; today: string; timeZone: string };
type ToolOutput = { rows: Record<string, unknown>[]; facts: AssistantFact[]; note?: string };

const EMPTY: ToolOutput = { rows: [], facts: [] };

/** Explains the `mine` column of `my_tasks` rows; the same definition as the Tugas page. */
const MINE_NOTE =
  'mine: assigned = ditugaskan kepada pengguna; created_unassigned = dibuat pengguna dan belum ada penanggung jawab, jadi assignee null';

/**
 * Due groups behind the assistant's "this week": today, tomorrow (only while it is still this week) and the
 * rest up to Sunday. The shared `week` group starts the day after tomorrow, because the Tugas page and
 * Beranda list today and tomorrow as their own groups; the assistant needs them in one answer.
 */
function weekGroups(today: string): ScheduleGroup[] {
  const sunday = shiftDate(weekStartDate(today), WEEK_LAST_OFFSET);
  return shiftDate(today, 1) <= sunday ? ['today', 'tomorrow', 'week'] : ['today'];
}

async function taskTool(
  p: Principal,
  input: Parameters<typeof listTasks>[1],
  clock: Clock,
): Promise<ToolOutput> {
  const dues = input.due === 'week' ? weekGroups(clock.today) : [input.due];
  const byId = new Map<string, TaskListItem>();
  for (const due of dues) {
    const res = await listTasks(p, { ...input, due, limit: TOOL_ROWS_MAX }, clock);
    if (!res.ok) return EMPTY;
    for (const t of res.items) byId.set(t.id, t);
  }
  const items = [...byId.values()].slice(0, TOOL_ROWS_MAX);
  const mine = input.scope === 'mine';
  return {
    note: mine ? MINE_NOTE : undefined,
    rows: items.map((t) => ({
      id: t.id,
      number: t.number,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      project: t.project.name,
      projectId: t.project.id,
      assignee: t.assignee?.name ?? null,
      ...(mine ? { mine: t.assignee ? 'assigned' : 'created_unassigned' } : {}),
    })),
    facts: [...items.map(taskFact), ...projectFacts(items)],
  };
}

const taskFact = (t: TaskListItem): AssistantFact => ({
  kind: 'task',
  id: t.id,
  label: t.title,
  number: t.number,
  projectId: t.project.id,
});

/** One project fact per distinct project of the rows, so `[[proyek:ID]]` for a row's `projectId` resolves. */
function projectFacts(items: TaskListItem[]): AssistantFact[] {
  const byId = new Map<string, AssistantFact>();
  for (const t of items) {
    byId.set(t.project.id, { kind: 'project', id: t.project.id, label: t.project.name });
  }
  return [...byId.values()];
}

async function projectTool(p: Principal, projectId: string, clock: Clock): Promise<ToolOutput> {
  const detail = await getProjectDetail(p, projectId, clock.now);
  // A hidden, trashed or missing project answers the same: nothing.
  if (!detail) return EMPTY;
  const plan = await getProjectPlan(p, projectId);
  return {
    rows: [
      {
        id: detail.id,
        name: detail.name,
        status: detail.status,
        priority: detail.priority,
        dueDate: detail.dueDate,
        lead: detail.lead?.name ?? null,
        progress: detail.progress,
        condition: detail.condition,
        taskCounts: detail.taskCounts,
        currentPhase: plan?.currentPhase?.name ?? null,
        nextMilestone: plan?.nextMilestone
          ? { title: plan.nextMilestone.title, dueDate: plan.nextMilestone.dueDate }
          : null,
      },
    ],
    facts: [{ kind: 'project', id: detail.id, label: detail.name }],
  };
}

async function eventsTool(p: Principal, clock: Clock): Promise<ToolOutput> {
  const from = weekStartDate(clock.today);
  const res = await listEvents(
    p,
    { range: { from, to: shiftDate(from, WEEK_LAST_OFFSET) }, limit: TOOL_ROWS_MAX },
    clock,
  );
  if (!res.ok) return EMPTY;
  return {
    rows: res.items.slice(0, TOOL_ROWS_MAX).map((e) => ({
      id: e.id,
      title: e.title,
      kind: e.kind,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      project: e.project?.name ?? null,
      canceled: e.canceledAt !== null,
    })),
    facts: [],
  };
}

async function runOne(p: Principal, call: AssistantToolCall, clock: Clock): Promise<ToolOutput> {
  switch (call.name) {
    case 'my_tasks':
      return taskTool(
        p,
        {
          scope: 'mine',
          status: call.args.status,
          due: call.args.due,
          projectId: call.args.projectId,
        },
        clock,
      );
    case 'search_tasks':
      return taskTool(p, { scope: 'all', q: call.args.q }, clock);
    case 'project_summary':
      return projectTool(p, call.args.projectId, clock);
    case 'events_this_week':
      return eventsTool(p, clock);
    case 'my_inbox':
      return { rows: [{ ...(await inboxCounts(p)) }], facts: [] };
  }
}

/** Runs validated calls with the user's own Principal; a failing tool is recorded in `errors`, never thrown. */
export async function runAssistantTools(
  principal: Principal,
  calls: AssistantToolCall[],
  at: Date = new Date(),
): Promise<AssistantToolRun> {
  const run: AssistantToolRun = { sets: [], facts: [], errors: [] };
  for (const call of calls) {
    try {
      const { today, timeZone } = homeNow(at);
      const out = await runOne(principal, call, { now: at, today, timeZone });
      run.sets.push({ tool: call.name, note: out.note, rows: out.rows });
      run.facts.push(...out.facts);
    } catch (e) {
      run.errors.push({ tool: call.name, message: e instanceof Error ? e.message : String(e) });
    }
  }
  return run;
}
