import { describe, expect, it } from 'bun:test';
import {
  buildAnswerRequest,
  HISTORY_MAX_MESSAGES,
  serializeFacts,
} from '../../server/assistant/assistant.prompt';
import { CORE_RULES } from '../../server/assistant/assistant.rules';

describe('buildAnswerRequest', () => {
  it('puts rules before DATA and ends with the question', () => {
    const r = buildAnswerRequest({
      tone: 'santai',
      facts: [{ tool: 'my_tasks', rows: [{ id: 't1', title: 'A' }] }],
      history: [],
      question: 'apa tugasku?',
    });
    expect(r.system.indexOf(CORE_RULES[0])).toBeLessThan(r.system.indexOf('DATA'));
    expect(r.system).toContain('"id":"t1"');
    expect(r.messages.at(-1)).toEqual({ role: 'user', content: 'apa tugasku?' });
  });

  it('keeps only the latest history messages', () => {
    const history = Array.from({ length: 10 }, (_, i) => ({
      role: 'user' as const,
      content: `m${i}`,
    }));
    const r = buildAnswerRequest({ facts: [], history, question: 'q' });
    expect(r.messages).toHaveLength(HISTORY_MAX_MESSAGES + 1);
    expect(r.messages[0].content).toBe('m4');
  });

  it('marks empty data', () => {
    expect(serializeFacts([])).toBe('(tidak ada data)');
    expect(serializeFacts([{ tool: 'x', rows: [] }])).toContain('(kosong)');
  });
});
