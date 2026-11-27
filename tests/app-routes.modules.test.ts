/**
 * Loads every route module registered in app/routes.ts (plus the root route) the way the server does, so a
 * broken import in a route file fails `bun run test` instead of surfacing only in typecheck or build (H-E9).
 * Each rendering route must also export `meta()` with a page title; redirect-only routes are exempt.
 * Limit: Bun binds a missing *named* export of an existing TS module to undefined instead of failing the
 * import (types may be erased), so that case is still caught only by `bun run typecheck`.
 */
import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import routes from '../app/routes';

type Entry = { file: string; children?: Entry[] };
type RouteModule = { default?: unknown; meta?: (args: unknown) => unknown };

const APP_DIR = path.join(import.meta.dir, '../app');
// The root route is implicit in React Router config but renders every page, so its meta is the global fallback.
const ROOT_ROUTE = 'root.tsx';
const BRAND = 'Simple PM';
// What a meta function may read during a render without loader data (an error or a not-yet-loaded page).
const META_ARGS = {
  data: undefined,
  loaderData: undefined,
  params: {},
  matches: [],
  location: { pathname: '/' },
};
// Importing ~60 modules (and their Mantine/server graphs) on a cold cache can exceed the 5 s default.
const IMPORT_TIMEOUT_MS = 60_000;

function flatten(entries: Entry[]): Entry[] {
  return entries.flatMap((e) => [e, ...flatten(e.children ?? [])]);
}

const routeFiles = (): string[] => [ROOT_ROUTE, ...flatten(routes as Entry[]).map((e) => e.file)];

/** Imports a route module; a failure is rethrown with the route file so the report names the culprit. */
async function loadRoute(file: string): Promise<RouteModule> {
  try {
    return (await import(path.join(APP_DIR, file))) as RouteModule;
  } catch (e) {
    throw new Error(`route module ${file} failed to load: ${(e as Error).message}`);
  }
}

/** Redirect-only: no component at all, or a component that renders nothing (its loader always redirects). */
function isRedirectOnly(mod: RouteModule): boolean {
  if (typeof mod.default !== 'function') return true;
  // Only reached for modules without meta; a real page component that uses hooks throws here and is
  // reported as missing meta, which is what it is.
  try {
    return (mod.default as () => unknown)() === null;
  } catch {
    return false;
  }
}

/** The title a meta function produces, or null when it returns none. */
function titleOf(meta: NonNullable<RouteModule['meta']>): string | null {
  const out = meta(META_ARGS);
  if (!Array.isArray(out)) return null;
  const tag = out.find((t): t is { title: string } => typeof t?.title === 'string');
  return tag?.title ?? null;
}

/** Problems of one loaded module against the meta rule (CLAUDE.md §SEO & Meta Tags); empty when it complies. */
function metaProblems(file: string, mod: RouteModule): string[] {
  if (typeof mod.meta !== 'function') {
    return isRedirectOnly(mod) ? [] : [`${file}: renders but exports no meta()`];
  }
  const title = titleOf(mod.meta);
  if (!title?.includes(BRAND))
    return [`${file}: meta() title ${JSON.stringify(title)} lacks "${BRAND}"`];
  return [];
}

describe('route modules (app/routes.ts)', () => {
  test(
    'every registered route module imports and each rendering route has a branded meta title',
    async () => {
      const files = routeFiles();
      expect(files.length).toBeGreaterThan(1);
      const problems: string[] = [];
      for (const file of files) problems.push(...metaProblems(file, await loadRoute(file)));
      expect(problems).toEqual([]);
    },
    IMPORT_TIMEOUT_MS,
  );
});

describe('route module checks (synthetic modules)', () => {
  const page = () => ({ type: 'page' });

  test('a missing module is reported with its route file', async () => {
    await expect(loadRoute('routes/does-not-exist.tsx')).rejects.toThrow(
      'route module routes/does-not-exist.tsx failed to load',
    );
  });

  test('a rendering route without meta is flagged', () => {
    expect(metaProblems('routes/x.tsx', { default: page })).toEqual([
      'routes/x.tsx: renders but exports no meta()',
    ]);
  });

  test('redirect-only routes (no component, or one that renders null) are exempt', () => {
    expect(metaProblems('routes/r.tsx', {})).toEqual([]);
    expect(metaProblems('routes/r.tsx', { default: () => null })).toEqual([]);
  });

  test('a meta title without the brand is flagged; a branded one passes', () => {
    expect(
      metaProblems('routes/x.tsx', { default: page, meta: () => [{ title: 'Tugas' }] }),
    ).toEqual(['routes/x.tsx: meta() title "Tugas" lacks "Simple PM"']);
    expect(
      metaProblems('routes/x.tsx', { default: page, meta: () => [{ title: 'Tugas — Simple PM' }] }),
    ).toEqual([]);
  });
});
