/**
 * `bun run smoke:prod:local` — `smoke:prod` for a worktree or clone in embedded-Postgres mode.
 *
 * `smoke:prod` boots `server/prod.ts`, whose env schema needs DATABASE_URL and BETTER_AUTH_SECRET; a fresh
 * worktree in local-PG mode has neither (H-E12). This wrapper creates + migrates `<db>_test` through
 * `ensureLocalTestDb()` (reusing a running cluster, or starting one it stops afterwards), generates a
 * throwaway secret in memory, and runs `bun run smoke:prod` with both. Exit code is smoke:prod's.
 *
 * Env-free like server/local-pg: it must not import server/env.ts, which would reject the very env it fixes.
 */
import { isLocalMode } from '../server/local-pg/paths';
import { ensureLocalTestDb, stopTestDb } from '../server/local-pg/test-db';
import {
  databaseName,
  SMOKE_PROD_COMMAND,
  smokeProdLocalEnv,
  throwawaySecret,
} from './smoke-prod-local.lib';

if (!isLocalMode()) {
  console.error(
    'smoke:prod:local hanya untuk mode Postgres lokal (DATABASE_URL kosong). Dengan DATABASE_URL terisi, jalankan `bun run smoke:prod` langsung.',
  );
  process.exit(2);
}

let code = 1;
try {
  const url = await ensureLocalTestDb();
  process.stdout.write(
    `smoke:prod:local → DB test "${databaseName(url)}", secret sekali-pakai di memori\n`,
  );
  const child = Bun.spawn([...SMOKE_PROD_COMMAND], {
    env: smokeProdLocalEnv(process.env, url, throwawaySecret()),
    stdio: ['inherit', 'inherit', 'inherit'],
  });
  code = await child.exited;
} catch (e) {
  console.error(`smoke:prod:local gagal: ${(e as Error).message}`);
} finally {
  await stopTestDb();
}
process.exit(code);
