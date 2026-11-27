/**
 * `bun run smoke:prod:local` (scripts/smoke-prod-local.ts): its package.json wiring and the pure helpers
 * that build the child env. The full run (build + boot + black-box checks) is exercised by running the
 * script itself; it needs a Postgres cluster and a build, so it is not repeated here.
 */
import { describe, expect, test } from 'bun:test';
import pkg from '../package.json';
import {
  databaseName,
  SECRET_BYTES,
  SMOKE_PROD_COMMAND,
  smokeProdLocalEnv,
  throwawaySecret,
} from '../scripts/smoke-prod-local.lib';
import { assertSecretStrength } from '../server/env-secret';

describe('smoke:prod:local wiring', () => {
  test('the script is registered and wraps smoke:prod instead of copying its steps', () => {
    expect(pkg.scripts['smoke:prod:local']).toBe('bun scripts/smoke-prod-local.ts');
    expect([...SMOKE_PROD_COMMAND]).toEqual(['bun', 'run', 'smoke:prod']);
    expect(pkg.scripts['smoke:prod']).toBeDefined();
  });
});

describe('throwawaySecret', () => {
  test('is hex of SECRET_BYTES bytes and passes the production strength check', () => {
    const secret = throwawaySecret();
    expect(secret).toMatch(new RegExp(`^[0-9a-f]{${SECRET_BYTES * 2}}$`));
    expect(() => assertSecretStrength(secret, true)).not.toThrow();
  });

  test('is fresh on every call', () => {
    expect(throwawaySecret()).not.toBe(throwawaySecret());
  });
});

describe('smokeProdLocalEnv', () => {
  const url = 'postgres://postgres@localhost:54329/sp_test?host=%2Ftmp%2Fsp-pg'; // test-only

  test('forces the test DB and the secret over values from .env, keeping everything else', () => {
    const env = smokeProdLocalEnv(
      { DATABASE_URL: '', BETTER_AUTH_SECRET: 'from-dotenv', LOCAL_PG_DB: 'sp' },
      url,
      'fresh',
    );
    expect(env).toEqual({ DATABASE_URL: url, BETTER_AUTH_SECRET: 'fresh', LOCAL_PG_DB: 'sp' });
  });

  test('does not mutate the env it is given', () => {
    const base = { DATABASE_URL: '' };
    smokeProdLocalEnv(base, url, 'fresh');
    expect(base).toEqual({ DATABASE_URL: '' });
  });

  test('databaseName names the target without the socket path', () => {
    expect(databaseName(url)).toBe('sp_test');
  });
});
