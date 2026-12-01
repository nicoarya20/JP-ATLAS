/**
 * Structure guard for the /api/app modules (S0B-18): empty stubs stay empty and listed until a
 * slice fills them, every module stays thin (no Drizzle, ≤10 routes), and app.ts mounts the gate first.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Elysia } from 'elysia';

const API_DIR = path.join(import.meta.dir, '../../server/api');
const MAX_ROUTES_PER_INSTANCE = 10;
const STUB_LABEL = /^\/\/ STUB\((S1|S2)\): diisi irisan .+; hapus dari tes app-stubs saat terisi$/m;

/** The stubs S0B-18 creates. A slice that fills one deletes its row here and the STUB comment there. */
/** Every S0B-18 stub is now filled; the list stays so a future stub module has a place to be declared. */
const STUBS: { file: string; plugin: string; prefix: string }[] = [];

/** Plugins slices have filled with routes (S1-02 projects, S1-04 picker, S1-05 trash, S1-06 profile, S2-03 tasks, S2-05 workflow, S2-06 detail, S3 I04 inbox, S3 B-06 home, S6 M03 team, S7 E-06 events, S7 E-07 event Trash): no longer stubs, still mounted by app.ts. `leaveApi` left the list with the leave routes in P14 CU-02. `projectDraftApi`/`projectTemplatesApi` (story-mode and template-mode, docs/plans/project-create-story-template.md) joined as their own modules — not nested in `projectsApi` — so each file stays within the route budget below. */
const FILLED = [
  // Left app.ts with GAP A-17: whoami answers `caps` now, so it is a feature route like the rest.
  'whoamiApi',
  'profileApi',
  'inboxApi',
  'homeApi',
  'projectsApi',
  'projectDraftApi',
  'projectTemplatesApi',
  'projectMembersApi',
  'teamPickerApi',
  'teamApi',
  'tasksApi',
  'taskWorkflowApi',
  'projectTrashApi',
  'projectScheduleApi',
  'trashApi',
  'taskDetailApi',
  'eventsApi',
  'eventTrashApi',
  // Phase D: the /app assistant (status, conversations, streamed messages).
  'assistantApi',
];

/** Modules that already predate the no-Drizzle rule; new ones must not join this list. */
const DB_ALLOWED = ['app-avatar.ts']; // legacy: avatar upload touches the user row directly

const read = (file: string) => readFileSync(path.join(API_DIR, file), 'utf8');
const appFiles = () => readdirSync(API_DIR).filter((f) => /^app(-.+)?\.ts$/.test(f));
const lines = (file: string) => read(file).trimEnd().split('\n').length;

/** Import lines that reach the database layer from a route module. */
function dbImports(source: string): string[] {
  return source
    .split('\n')
    .filter((l) => /^\s*import\b/.test(l) || /\bfrom\s+['"]/.test(l))
    .filter(
      (l) => /['"]drizzle-orm(\/[^'"]*)?['"]/.test(l) || /['"](\.\.?\/)+db(\/[^'"]*)?['"]/.test(l),
    );
}

describe('stubs', () => {
  test.each(STUBS)('$file is an empty prefixed plugin carrying the STUB label', async (s) => {
    const mod = (await import(path.join(API_DIR, s.file))) as Record<string, unknown>;
    const plugin = mod[s.plugin];
    expect(plugin).toBeInstanceOf(Elysia);
    expect((plugin as Elysia).routes).toHaveLength(0);
    expect(read(s.file)).toMatch(STUB_LABEL);
    expect(read(s.file)).toContain(`prefix: '${s.prefix}'`);
  });

  test('the STUB labels in server/api are exactly the listed stubs', () => {
    const labelled = appFiles().filter((f) => /\/\/ STUB\(/.test(read(f)));
    expect(labelled.sort()).toEqual(STUBS.map((s) => s.file).sort());
  });
});

describe('app.ts', () => {
  const source = read('app.ts');
  const mounts = [...source.matchAll(/\.use\((\w+)\)/g)].map((m) => m[1]);

  test('mounts the gate first, then every stub and every filled plugin', () => {
    expect(mounts[0]).toBe('appContext');
    // Order past the gate is free: only the gate must come first (a parent's hooks reach later routes only).
    expect(mounts.slice(1).sort()).toEqual([...FILLED, ...STUBS.map((s) => s.plugin)].sort());
  });

  test('hosts the example routes without role casts', () => {
    expect(source).not.toContain('NonNullable');
  });
});

describe('module hygiene', () => {
  test('the scanner flags db and drizzle imports and ignores the rest', () => {
    expect(dbImports(`import { eq } from 'drizzle-orm';`)).toHaveLength(1);
    expect(dbImports(`import { db } from '../db';`)).toHaveLength(1);
    expect(dbImports(`import { user } from "../db/schema";`)).toHaveLength(1);
    expect(
      dbImports(`import { Elysia } from 'elysia';\nimport { x } from './app-db-view';`),
    ).toEqual([]);
  });

  test('no app-*.ts imports Drizzle or the db (except the listed legacy module)', () => {
    const offenders = appFiles()
      .filter((f) => !DB_ALLOWED.includes(f))
      .filter((f) => dbImports(read(f)).length > 0);
    expect(offenders).toEqual([]);
  });

  test('every module instance stays within the route budget', async () => {
    // app.ts and the assemblers (schedule; events: it mounts read, write, notes, photos and
    // outcomes and defines no route itself) only aggregate routers that each stay within the budget.
    const modules = appFiles().filter(
      (f) => !['app.ts', 'app-projects.schedule.ts', 'app-events.ts'].includes(f),
    );
    for (const file of modules) {
      const mod = (await import(path.join(API_DIR, file))) as Record<string, unknown>;
      for (const value of Object.values(mod)) {
        if (value instanceof Elysia) {
          expect(value.routes.length).toBeLessThanOrEqual(MAX_ROUTES_PER_INSTANCE);
        }
      }
    }
  });

  test('the excluded assemblers define no route of their own', () => {
    for (const file of ['app-projects.schedule.ts', 'app-events.ts']) {
      expect(read(file)).not.toMatch(/\.(get|post|put|patch|delete|all)\(/);
    }
  });

  test.each([
    ['app.ts', 64], // 60 until the Beranda added an import and a mount; the leave assembler left in P14 CU-02; +2 for the Phase D assistant mount
    ['app-context.ts', 90],
    ['app-common.ts', 80],
    ['app-projects.ts', 150],
    ['app-projects.draft.ts', 150],
    ['app-projects.templates.ts', 150],
    ['app-projects.templates.schema.ts', 150],
    ['app-projects.members.ts', 150],
    ['app-profile.ts', 150],
    ['app-tasks.ts', 150],
    ['app-tasks.write.ts', 150],
    ['app-tasks.schema.ts', 150],
    ['app-tasks.workflow.ts', 140],
    ['app-projects.trash.ts', 150],
    ['app-trash.ts', 150],
    ['app-whoami.ts', 150],
    ['app-tasks.detail.ts', 150],
    ['app-events.ts', 40],
    ['app-events.read.ts', 150],
    ['app-events.write.ts', 150],
    ['app-events.notes.ts', 150],
    ['app-events.schema.ts', 150],
    ['app-team.ts', 150],
    ...STUBS.map((s) => [s.file, 150] as const),
  ] as const)('%s stays within %d lines', (file, max) => {
    expect(lines(file)).toBeLessThanOrEqual(max);
  });
});
