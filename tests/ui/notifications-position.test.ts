/** QC-14b: toasts must not cover the desktop top bar ("+ Tambah", bell, account), so none sits at the top. */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const ROOT_SOURCE = readFileSync('app/root.tsx', 'utf8');
const mounts = [...ROOT_SOURCE.matchAll(/<Notifications\b[^>]*>/g)].map((m) => m[0]);

describe('Notifications placement (QC-14b)', () => {
  it('mounts one Notifications container in the root', () => {
    expect(mounts).toHaveLength(1);
  });

  it('places toasts at the bottom right, clear of the sticky top bar', () => {
    expect(mounts[0]).toContain('position="bottom-right"');
    expect(mounts[0]).not.toMatch(/position="top-/);
  });
});
