import { describe, expect, it } from 'bun:test';
import { type AssistantFact, resolveLinks } from '../../server/assistant/assistant.links';

const FACTS: AssistantFact[] = [
  { kind: 'task', id: 't1', label: 'Tulis dokumen', number: 11, projectId: 'p1' },
  { kind: 'task', id: 't2', label: 'Uji API', number: 12, projectId: 'p1' },
  { kind: 'task', id: 't3', label: 'Pasang lampu', number: 13, projectId: 'p2' },
  { kind: 'task', id: 't4', label: 'Tanpa proyek', number: 14 },
  { kind: 'project', id: 'p1', label: 'Proyek Alfa' },
  { kind: 'project', id: 'p2', label: 'Proyek Beta' },
];

describe('resolveLinks project links', () => {
  it('adds the project link of a task even when the model wrote no project marker', () => {
    const r = resolveLinks('Kerjakan [[tugas:t1]] hari ini.', FACTS);
    expect(r.links.map((l) => [l.kind, l.id, l.href])).toEqual([
      ['task', 't1', '/app/tasks/11'],
      ['project', 'p1', '/app/projects/p1'],
    ]);
    expect(r.text).toBe('Kerjakan Tulis dokumen hari ini.');
  });

  it('lists each project once, right after its first task', () => {
    const r = resolveLinks('[[tugas:t1]], [[tugas:t3]], [[tugas:t2]] dan [[proyek:p2]]', FACTS);
    expect(r.links.map((l) => `${l.kind}:${l.id}`)).toEqual([
      'task:t1',
      'project:p1',
      'task:t3',
      'project:p2',
      'task:t2',
    ]);
  });

  it('keeps a task without a project, or with an unknown one, to its own link', () => {
    expect(resolveLinks('[[tugas:t4]]', FACTS).links).toHaveLength(1);
    const orphan: AssistantFact[] = [
      { kind: 'task', id: 'x', label: 'X', number: 1, projectId: 'zz' },
    ];
    expect(resolveLinks('[[tugas:x]]', orphan).links).toHaveLength(1);
  });
});

describe('resolveLinks label period', () => {
  const fact = (label: string): AssistantFact[] => [{ kind: 'project', id: 'p', label }];

  it('drops a single final period before " (", mid-sentence and at the end of a line', () => {
    expect(resolveLinks('[[proyek:p]] (todo)', fact('Swagger).')).text).toBe('Swagger) (todo)');
    expect(resolveLinks('[[proyek:p]] is also here', fact('Swagger).')).text).toBe(
      'Swagger) is also here',
    );
    expect(resolveLinks('Lihat [[proyek:p]]\nBaris dua', fact('Bangun desa.')).text).toBe(
      'Lihat Bangun desa\nBaris dua',
    );
    expect(resolveLinks('Lihat [[proyek:p]]', fact('Bangun desa.')).text).toBe('Lihat Bangun desa');
  });

  it('keeps an ellipsis', () => {
    expect(resolveLinks('Lihat [[proyek:p]] ya', fact('Nanti...')).text).toBe('Lihat Nanti... ya');
  });
});

describe('resolveLinks chip label', () => {
  it('drops a single final period on the chip too, but keeps "..." and inner dots', () => {
    const label = (l: string) =>
      resolveLinks('[[proyek:p]]', [{ kind: 'project', id: 'p', label: l }]).links[0]?.label;
    expect(label('Bangun desa.')).toBe('Bangun desa');
    expect(label('Nanti...')).toBe('Nanti...');
    expect(label('Rapat 3 p.m. harian')).toBe('Rapat 3 p.m. harian');
  });

  it('applies the same to an auto-added project chip', () => {
    const facts: AssistantFact[] = [
      { kind: 'task', id: 't', label: 'T', number: 1, projectId: 'p' },
      { kind: 'project', id: 'p', label: 'Swagger).' },
    ];
    expect(resolveLinks('[[tugas:t]]', facts).links[1]?.label).toBe('Swagger)');
  });
});
