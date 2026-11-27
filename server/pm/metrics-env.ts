/** Server-only: applies validated env overrides on top of the pure `METRICS` defaults (R03 §3.5). */

import { logger } from '../logger';
import { METRICS } from '../metrics/config';
import { DEFAULT_TIME_ZONE, isKnownTimeZone, teamTimeZoneOverride } from '../metrics/team-zone';
import type { MetricsConfig } from '../metrics/types';

// Upper bound for day-count overrides: a typo like 3000000 must not silently disable a rule.
const MAX_DAYS = 3650;

const ratio = (v: string) => /^\d*\.?\d+$/.test(v) && Number(v) <= 1;
const days = (v: string) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= MAX_DAYS;

const RULES: ReadonlyArray<[env: string, key: keyof MetricsConfig, ok: (v: string) => boolean]> = [
  ['APP_TIME_ZONE', 'TIME_ZONE', isKnownTimeZone],
  ['PROJECT_AT_RISK_OVERDUE_RATIO', 'AT_RISK_OVERDUE_RATIO', ratio],
  ['TASK_STALE_DAYS', 'TASK_STALE_DAYS', days],
  ['TRASH_RETENTION_DAYS', 'TRASH_RETENTION_DAYS', days],
];

/** `METRICS` with env overrides applied; an invalid value falls back to the default and warns by name only. */
export function resolveMetrics(
  source: Record<string, string | undefined> = process.env,
): MetricsConfig {
  const out: Record<string, unknown> = { ...METRICS };
  let envZone: string | null = null;
  for (const [name, key, ok] of RULES) {
    const raw = source[name]?.trim();
    if (!raw) continue; // empty means unset, like server/env.ts
    if (!ok(raw)) {
      // The raw value is left out of the log on purpose: it may be a mistyped secret.
      logger.warn({ variable: name }, 'invalid metrics override ignored; using default');
      continue;
    }
    if (key === 'TIME_ZONE') envZone = raw;
    else out[key] = Number(raw);
  }
  // Live, like METRICS.TIME_ZONE: the Admin setting (primed into the team-zone slot) wins over
  // APP_TIME_ZONE, which is only the fallback while nothing is stored (QC-09, ADR 0006).
  Object.defineProperty(out, 'TIME_ZONE', {
    get: () => teamTimeZoneOverride() ?? envZone ?? DEFAULT_TIME_ZONE,
    enumerable: true,
  });
  return Object.freeze(out) as unknown as MetricsConfig;
}

/** `APP_TIME_ZONE` when it names a real zone, else null — the team zone before Admin picks one. */
export function envTimeZone(
  source: Record<string, string | undefined> = process.env,
): string | null {
  const raw = source.APP_TIME_ZONE?.trim();
  return raw && isKnownTimeZone(raw) ? raw : null;
}

let cached: MetricsConfig | undefined;

/** Process-wide metrics config, resolved from the environment on first use. */
export function getMetrics(): MetricsConfig {
  cached ??= resolveMetrics();
  return cached;
}
