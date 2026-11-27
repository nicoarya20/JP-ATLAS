/**
 * Conditional suites with a written reason (H-E13). A suite that needs something the machine may
 * not have — an env var, an installed runtime, a binary — runs through `describeIf`, and when it
 * is skipped its name says exactly what is missing, so "green for the agent" and "green for the
 * user" can be compared line by line instead of by skip count. The list of env vars lives in
 * CLAUDE.md §Test.
 */
import { describe } from 'bun:test';

/** One precondition of a suite: whether it holds, and in words what is missing when it does not. */
export type Requirement = { met: boolean; missing: string };

/** Unset and empty (`KEY=`) both count as missing, like `server/env.ts`. */
function envValue(name: string, source: Record<string, string | undefined>): string | null {
  const raw = source[name]?.trim();
  return raw ? raw : null;
}

/**
 * Every var in `names` set; `minLength` mirrors a schema minimum such as `MCP_ADMIN_TOKEN` ≥ 32,
 * so a short value is reported as such instead of skipping silently or failing later.
 */
export function requireEnv(
  names: readonly string[],
  opts: { minLength?: number; source?: Record<string, string | undefined> } = {},
): Requirement {
  const source = opts.source ?? process.env;
  const min = opts.minLength ?? 1;
  const missing = names.filter((n) => (envValue(n, source)?.length ?? 0) < min);
  const what = opts.minLength ? ` (≥ ${opts.minLength} karakter)` : '';
  return {
    met: missing.length === 0,
    missing: missing.length ? `env ${missing.join(', ')}${what} belum di-set` : '',
  };
}

/** A precondition that is not an env var (runtime installed, binary on PATH). */
export function requirement(met: boolean, missing: string): Requirement {
  return { met, missing: met ? '' : missing };
}

/** The suite name as run, or with the reason appended when any requirement is unmet. */
export function conditionalName(name: string, reqs: readonly Requirement[]): string {
  const unmet = reqs.filter((r) => !r.met).map((r) => r.missing);
  return unmet.length ? `${name} [DILEWATI: ${unmet.join('; ')}]` : name;
}

/** `describe` when every requirement holds; otherwise `describe.skip` named with what is missing. */
export function describeIf(
  reqs: Requirement | readonly Requirement[],
  name: string,
  fn: () => void,
): void {
  const list: readonly Requirement[] = 'met' in reqs ? [reqs] : reqs;
  const met = list.every((r) => r.met);
  const title = conditionalName(name, list);
  // bun's summary prints only a skip count, so the reason is also written once to stderr.
  if (!met) console.warn(`[tes dilewati] ${title}`);
  (met ? describe : describe.skip)(title, fn);
}
