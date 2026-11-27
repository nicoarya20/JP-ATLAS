/** Pure helpers of `bun run smoke:prod:local` (scripts/smoke-prod-local.ts), kept apart so they can be tested. */

/** Bytes of entropy in the throwaway auth secret: 64 hex chars, well above the production minimum (server/env-secret.ts). */
export const SECRET_BYTES = 32;

/** The command the wrapper hands the prepared env to; `smoke:prod` itself stays the single source of the steps. */
export const SMOKE_PROD_COMMAND = ['bun', 'run', 'smoke:prod'] as const;

/** A fresh random secret, hex-encoded; it lives only in this process and the child's env, never on disk. */
export function throwawaySecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SECRET_BYTES));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The child env: the caller's env with the test DB and the throwaway secret forced over whatever `.env` set. */
export function smokeProdLocalEnv(
  base: Record<string, string | undefined>,
  databaseUrl: string,
  secret: string,
): Record<string, string | undefined> {
  return { ...base, DATABASE_URL: databaseUrl, BETTER_AUTH_SECRET: secret };
}

/** The database name in a Postgres URL, for a log line that names the target without printing the URL. */
export function databaseName(url: string): string {
  return new URL(url).pathname.replace(/^\//, '');
}
