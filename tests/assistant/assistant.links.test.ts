import { describe, expect, it } from 'bun:test';
import { type AssistantFact, resolveLinks } from '../../server/assistant/assistant.links';

const FACTS: AssistantFact[] = [
  { kind: 'task', id: 't1', label: 'Siapkan laporan', number: 12 },
  { kind: 'project', id: 'p 1', label: 'Proyek Alfa' },
  { kind: 'task', id: 't2', label: 'Tanpa nomor' },
];

describe('resolveLinks', () => {
  it('strips an unknown id and keeps no link for it', () => {
    const r = resolveLinks('Lihat [[tugas:zzz]] dulu.', FACTS);
    expect(r.links).toEqual([]);
    expect(r.text).toBe('Lihat dulu.');
  });

  it('keeps a known task and project with existing routes', () => {
    const r = resolveLinks('Kerjakan [[tugas:t1]] di [[proyek:p 1]].', FACTS);
    expect(r.links).toEqual([
      { kind: 'task', id: 't1', label: 'Siapkan laporan', href: '/app/tasks/12' },
      { kind: 'project', id: 'p 1', label: 'Proyek Alfa', href: '/app/projects/p%201' },
    ]);
    expect(r.text).toBe('Kerjakan Siapkan laporan di Proyek Alfa.');
  });

  it('dedupes repeated markers', () => {
    const r = resolveLinks('[[tugas:t1]] lalu [[tugas:t1]]', FACTS);
    expect(r.links).toHaveLength(1);
  });

  it('does not match the wrong kind for an id', () => {
    expect(resolveLinks('[[proyek:t1]]', FACTS).links).toEqual([]);
  });

  it('drops a task fact that has no number and ignores malformed markers', () => {
    const r = resolveLinks('[[tugas:t2]] [[tugas:]] [[tugas:t1] [[foo:t1]]', FACTS);
    expect(r.links).toEqual([]);
    expect(r.text).toContain('[[tugas:t1]');
    expect(r.text).toContain('[[foo:t1]]');
  });
});
