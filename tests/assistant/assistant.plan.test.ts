import { describe, expect, it } from 'bun:test';
import {
  buildPlanCall,
  PLAN_CALLS_MAX,
  PLAN_TOOL_NAME,
  parsePlan,
} from '../../server/assistant/assistant.plan';
import { ASSISTANT_TOOL_NAMES } from '../../server/assistant/assistant.tools.defs';

describe('buildPlanCall', () => {
  it('forces one tool listing every data tool and carries the question', () => {
    const call = buildPlanCall('tugas saya apa?');
    expect(call.user).toBe('tugas saya apa?');
    expect(call.tool.name).toBe(PLAN_TOOL_NAME);
    expect(JSON.stringify(call.tool.input_schema)).toContain(ASSISTANT_TOOL_NAMES[0]);
    for (const n of ASSISTANT_TOOL_NAMES)
      expect(JSON.stringify(call.tool.input_schema)).toContain(n);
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
