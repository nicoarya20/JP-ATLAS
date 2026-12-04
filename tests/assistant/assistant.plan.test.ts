import { describe, expect, it } from 'bun:test';
import {
  buildPlanCall,
  PLAN_CALLS_MAX,
  PLAN_TOOL_NAME,
  parsePlan,
} from '../../server/assistant/assistant.plan';
import type { AssistantContext } from '../../server/assistant/assistant.prompt';
import {
  ASSISTANT_TOOL_DEFS,
  ASSISTANT_TOOL_NAMES,
} from '../../server/assistant/assistant.tools.defs';

describe('buildPlanCall', () => {
  it('forces one tool listing every data tool and carries the question', () => {
    const call = buildPlanCall('tugas saya apa?');
    expect(call.user).toBe('tugas saya apa?');
    expect(call.tool.name).toBe(PLAN_TOOL_NAME);
    expect(JSON.stringify(call.tool.input_schema)).toContain(ASSISTANT_TOOL_NAMES[0]);
    for (const n of ASSISTANT_TOOL_NAMES.filter((x) => x !== 'project_summary'))
      expect(JSON.stringify(call.tool.input_schema)).toContain(n);
  });
});

const CONTEXT: AssistantContext = {
  today: '2026-12-04',
  dateLabel: 'Jumat, 4 Desember 2026',
  timeZone: 'Asia/Jakarta', // test-only
  userName: 'Budi',
  userId: 'u-1',
};

describe('buildPlanCall tool knowledge', () => {
  const call = buildPlanCall('tugas saya minggu ini', CONTEXT);
  const schema = JSON.stringify(call.tool.input_schema);

  it('carries every tool description and the due enum in the schema, the tool text and the system', () => {
    for (const t of ASSISTANT_TOOL_DEFS.filter((d) => d.name !== 'project_summary')) {
      expect(call.system).toContain(t.description);
      expect(call.tool.description).toContain(t.description);
    }
    expect(schema).toContain('"enum":["overdue","today","tomorrow","week","later","none"]');
    expect(schema).toContain('"properties"');
  });

  it('has the context line with today, zone and user, and the week/today instruction', () => {
    expect(call.system).toContain('KONTEKS:');
    expect(call.system).toContain('2026-12-04');
    expect(call.system).toContain('Asia/Jakarta');
    expect(call.system).toContain('id=u-1');
    expect(call.system).toContain('"minggu ini"/"pekan ini"/"this week" -> due="week"');
    expect(call.system).toContain('"hari ini"/"today" -> due="today"');
    expect(call.system).toContain('my_tasks');
  });

  it('is one plain tool whose input schema both adapters pass through unchanged', () => {
    expect(call.tool.name).toBe(PLAN_TOOL_NAME);
    expect((call.tool.input_schema as { type: string }).type).toBe('object');
  });

  it('still builds without a context', () => {
    expect(buildPlanCall('x').system).not.toContain('KONTEKS:');
  });

  it('keeps the planner args validation: a bad due is rejected', () => {
    expect(parsePlan({ calls: [{ name: 'my_tasks', args: { due: 'week' } }] })).toHaveLength(1);
    expect(parsePlan({ calls: [{ name: 'my_tasks', args: { due: 'minggu' } }] })).toEqual([]);
  });
});

describe('planner-facing schema', () => {
  it('has no projectId anywhere and does not offer project_summary, which needs one', () => {
    const call = buildPlanCall('x', CONTEXT);
    expect(JSON.stringify(call.tool.input_schema)).not.toContain('projectId');
    expect(call.system).not.toContain('projectId');
    expect(JSON.stringify(call.tool.input_schema)).not.toContain('project_summary');
  });

  it('still accepts a server-side project id on a validated call', () => {
    expect(parsePlan({ calls: [{ name: 'project_summary', args: { projectId: 'p' } }] })).toEqual([
      { name: 'project_summary', args: { projectId: 'p' } },
    ]);
  });
});

describe('parsePlan merged args', () => {
  it('silently drops a key that belongs to another tool', () => {
    expect(
      parsePlan({ calls: [{ name: 'search_tasks', args: { q: 'api', due: 'week' } }] }),
    ).toEqual([{ name: 'search_tasks', args: { q: 'api' } }]);
    expect(parsePlan({ calls: [{ name: 'my_inbox', args: { due: 'week' } }] })).toEqual([
      { name: 'my_inbox', args: {} },
    ]);
  });

  it("still rejects a bad value of the tool's own field", () => {
    expect(parsePlan({ calls: [{ name: 'search_tasks', args: { q: '', due: 'week' } }] })).toEqual(
      [],
    );
    expect(parsePlan({ calls: [{ name: 'my_tasks', args: { due: 'soon', q: 'x' } }] })).toEqual([]);
  });

  it('keeps the valid calls when another call of the same plan is invalid', () => {
    const calls = parsePlan({
      calls: [
        { name: 'my_tasks', args: { due: 'bad' } },
        { name: 'my_tasks', args: { due: 'week', q: 'x' } },
        { name: 'search_tasks', args: { q: 'api' } },
      ],
    });
    expect(calls).toEqual([
      { name: 'my_tasks', args: { due: 'week' } },
      { name: 'search_tasks', args: { q: 'api' } },
    ]);
  });
});

describe('parsePlan', () => {
  it('keeps valid calls, drops invalid ones and caps the count', () => {
    const many = Array.from({ length: PLAN_CALLS_MAX + 3 }, () => ({ name: 'my_inbox' }));
    const calls = parsePlan({
      calls: [{ name: 'evil' }, { name: 'search_tasks', args: { q: 'x' } }, ...many],
    });
    expect(calls).toHaveLength(PLAN_CALLS_MAX);
    expect(calls[0]).toEqual({ name: 'search_tasks', args: { q: 'x' } });
  });

  it('passes a project id to my_tasks and rejects an empty or non-text one', () => {
    expect(parsePlan({ calls: [{ name: 'my_tasks', args: { projectId: ' p1 ' } }] })).toEqual([
      { name: 'my_tasks', args: { projectId: 'p1' } },
    ]);
    expect(parsePlan({ calls: [{ name: 'my_tasks', args: { projectId: '' } }] })).toEqual([]);
    expect(parsePlan({ calls: [{ name: 'my_tasks', args: { projectId: 5 } }] })).toEqual([]);
  });

  it('returns an empty plan for malformed output', () => {
    expect(parsePlan(null)).toEqual([]);
    expect(parsePlan({ calls: 'x' })).toEqual([]);
    expect(parsePlan({})).toEqual([]);
  });
});
