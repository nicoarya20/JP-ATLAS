import { describe, expect, it } from 'bun:test';
import {
  type AssistantFact,
  lineTail,
  resolveLinks,
  SENT_TAIL_MAX,
} from '../../server/assistant/assistant.links';

describe('resolveLinks with the already-sent tail of the line', () => {
  const FACT: AssistantFact[] = [{ kind: 'task', id: 'T1', label: 'Siapkan laporan', number: 3 }];

  it('drops the marker when the sent line already ends with the title', () => {
    const r = resolveLinks(' [[tugas:T1]] jatuh tempo.', FACT, 'Tugasmu: Siapkan laporan');
    expect(r.text).toBe(' jatuh tempo.');
    expect(r.links).toHaveLength(1);
  });

  it('writes the title when the sent line does not end with it', () => {
    expect(resolveLinks('[[tugas:T1]] ok', FACT, 'Tugasmu: ').text).toBe('Siapkan laporan ok');
  });
});

describe('lineTail', () => {
  it('keeps only the text after the last newline, capped', () => {
    expect(lineTail('a\nb', 'c')).toBe('bc');
    expect(lineTail('a\n', 'x\n')).toBe('');
    expect(lineTail('', 'y'.repeat(SENT_TAIL_MAX + 5))).toHaveLength(SENT_TAIL_MAX);
  });
});
