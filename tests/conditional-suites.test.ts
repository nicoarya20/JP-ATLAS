/** H-E13: a skipped conditional suite names what is missing, and the env rule matches server/env.ts. */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { Glob } from 'bun';
import { conditionalName, requireEnv, requirement } from './support/conditional';

describe('requireEnv', () => {
  test('a set var is met and carries no reason', () => {
    expect(requireEnv(['A'], { source: { A: 'x' } })).toEqual({ met: true, missing: '' });
  });

  test('unset and empty (`KEY=`) are both missing, and every missing name is listed', () => {
    const r = requireEnv(['A', 'B', 'C'], { source: { A: '', B: '   ', C: 'ok' } });
    expect(r.met).toBe(false);
    expect(r.missing).toBe('env A, B belum di-set');
  });

  test('a value shorter than minLength counts as missing and the minimum is stated', () => {
    const r = requireEnv(['MCP_ADMIN_TOKEN'], {
      minLength: 32,
      source: { MCP_ADMIN_TOKEN: 'short' }, // test-only
    });
    expect(r.met).toBe(false);
    expect(r.missing).toBe('env MCP_ADMIN_TOKEN (≥ 32 karakter) belum di-set');
  });
});

describe('conditionalName', () => {
  test('a met suite keeps its name', () => {
    expect(conditionalName('suite', [requirement(true, 'ignored')])).toBe('suite');
  });

  test('an unmet suite names every missing precondition', () => {
    const name = conditionalName('suite', [
      requirement(false, 'program `zip` tidak ada di PATH'),
      requireEnv(['PM_PERF'], { source: {} }),
    ]);
    expect(name).toBe(
      'suite [DILEWATI: program `zip` tidak ada di PATH; env PM_PERF belum di-set]',
    );
  });
});

describe('every conditional suite states its reason', () => {
  test('no bare describe.skipIf / describe.skip toggle is left under tests/', () => {
    // A bare toggle skips without saying why — the H-E13 failure. `describeIf` is the one way.
    const offenders: string[] = [];
    for (const file of new Glob('**/*.test.{ts,tsx}').scanSync('tests')) {
      const src = readFileSync(`tests/${file}`, 'utf8');
      if (/describe\.skipIf\(|\?\s*describe\s*:\s*describe\.skip/.test(src)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
