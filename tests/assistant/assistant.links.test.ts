import { describe, expect, it } from 'bun:test';
import {
  type AssistantFact,
  resolveLinks,
  splitPending,
} from '../../server/assistant/assistant.links';

const FACTS: AssistantFact[] = [
  { kind: 'task', id: 't1', label: 'Siapkan laporan', number: 12 },
  { kind: 'project', id: 'p-1', label: 'Proyek Alfa' },
  { kind: 'task', id: 't2', label: 'Tanpa nomor' },
];

describe('resolveLinks', () => {
  it('strips an unknown id and keeps no link for it', () => {
    const r = resolveLinks('Lihat [[tugas:zzz]] dulu.', FACTS);
    expect(r.links).toEqual([]);
    expect(r.text).toBe('Lihat dulu.');
  });

  it('keeps a known task and project with existing routes', () => {
    const r = resolveLinks('Kerjakan [[tugas:t1]] di [[proyek:p-1]].', FACTS);
    expect(r.links).toEqual([
      { kind: 'task', id: 't1', label: 'Siapkan laporan', href: '/app/tasks/12' },
      { kind: 'project', id: 'p-1', label: 'Proyek Alfa', href: '/app/projects/p-1' },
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

describe('resolveLinks without doubled titles', () => {
  const T1: AssistantFact[] = [
    { kind: 'task', id: 'T1', label: 'PM menagih teks', number: 7 },
    { kind: 'task', id: 'T2', label: 'Rapikan arsip', number: 8 },
  ];

  it('drops the marker when the model wrote the title right after it', () => {
    const r = resolveLinks('- [[tugas:T1]] PM menagih teks. Tenggat 5 Des', T1);
    expect(r.text).toBe('- PM menagih teks. Tenggat 5 Des');
    expect(r.links).toEqual([
      { kind: 'task', id: 'T1', label: 'PM menagih teks', href: '/app/tasks/7' },
    ]);
  });

  it('drops the marker when the title is right before it, even bold or in quotes', () => {
    expect(resolveLinks('PM menagih teks [[tugas:T1]] jatuh tempo.', T1).text).toBe(
      'PM menagih teks jatuh tempo.',
    );
    expect(resolveLinks('**PM menagih teks** [[tugas:T1]]', T1).text).toBe('**PM menagih teks** ');
    expect(resolveLinks('"pm menagih teks" - [[tugas:T1]]', T1).text).toBe('"pm menagih teks" - ');
  });

  it('still writes the title for a bare marker', () => {
    expect(resolveLinks('Kerjakan [[tugas:T1]] dulu, lalu [[tugas:T2]].', T1).text).toBe(
      'Kerjakan PM menagih teks dulu, lalu Rapikan arsip.',
    );
  });

  it("does not take another item's title next to the marker as its own", () => {
    expect(resolveLinks('[[tugas:T1]] Rapikan arsip', T1).text).toBe(
      'PM menagih teks Rapikan arsip',
    );
  });
});

describe('splitPending', () => {
  it('sends plain text at once', () => {
    expect(splitPending('Halo dunia')).toEqual(['Halo dunia', '']);
  });

  it('holds a trailing single bracket and an unfinished marker', () => {
    expect(splitPending('Lihat [')).toEqual(['Lihat ', '[']);
    expect(splitPending('Lihat [[tugas:T')).toEqual(['', 'Lihat [[tugas:T']);
  });

  it('holds a whole line that has a marker until its newline, and sends other lines at once', () => {
    expect(splitPending('Awal\n- [[tugas:T1]] Judul')).toEqual(['Awal\n', '- [[tugas:T1]] Judul']);
    expect(splitPending('Awal\n- ')).toEqual(['Awal\n- ', '']);
    expect(splitPending('10 tugas terbuka')).toEqual(['10 tugas terbuka', '']);
    expect(splitPending('Awal\n- [[tugas:T1]] Judul\n')).toEqual([
      'Awal\n- [[tugas:T1]] Judul\n',
      '',
    ]);
  });
});
