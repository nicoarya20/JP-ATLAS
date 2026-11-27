/**
 * `cd mobile && bun run typecheck` must not depend on Expo having run once: the `pretypecheck` step writes
 * the gitignored `mobile/expo-env.d.ts` when it is missing (H-E19), and leaves an existing one alone.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mobilePkg from '../mobile/package.json';

const EXPO_ENV = 'expo-env.d.ts';
const REFERENCE = '/// <reference types="expo/types" />\n';
const scripts: Record<string, string> = mobilePkg.scripts;

let dir = '';
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = '';
});

/** Runs the pretypecheck command in a scratch directory standing in for mobile/. */
async function runPretypecheck(): Promise<number> {
  const proc = Bun.spawn(['sh', '-c', scripts.pretypecheck], {
    cwd: dir,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return proc.exited;
}

describe('mobile pretypecheck', () => {
  test('is wired before typecheck', () => {
    expect(scripts.pretypecheck).toBeDefined();
    expect(scripts.typecheck).toContain('tsc --noEmit');
  });

  test('writes expo-env.d.ts with the Expo types reference when it is missing', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'sp-expo-env-'));
    expect(await runPretypecheck()).toBe(0);
    expect(await readFile(path.join(dir, EXPO_ENV), 'utf8')).toBe(REFERENCE);
  });

  test('leaves an existing expo-env.d.ts untouched (Expo owns its content)', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'sp-expo-env-'));
    const existing = `${REFERENCE}\n// written by Expo\n`;
    await writeFile(path.join(dir, EXPO_ENV), existing);
    expect(await runPretypecheck()).toBe(0);
    expect(await readFile(path.join(dir, EXPO_ENV), 'utf8')).toBe(existing);
  });

  test('the generated file stays gitignored, so it is never committed', async () => {
    const ignore = await readFile(path.join(import.meta.dir, '../mobile/.gitignore'), 'utf8');
    expect(ignore.split('\n').map((l) => l.trim())).toContain(EXPO_ENV);
  });
});
