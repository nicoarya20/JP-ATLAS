/**
 * Team time zone setting (QC-09, ADR 0006). Admin picks WIB, WITA or WIT; the choice is stored in
 * `app_setting.team_time_zone` and pushed into the process-wide slot `METRICS.TIME_ZONE` reads
 * (`server/metrics/team-zone.ts`), so every "today", reminder and briefing follows it without any
 * caller changing. NULL = not chosen: `APP_TIME_ZONE` if it names a real zone, else Asia/Jakarta —
 * the behaviour before this setting existed.
 */
import { logger } from './logger';
import {
  DEFAULT_TIME_ZONE,
  isTeamTimeZone,
  setTeamTimeZone,
  TEAM_TIME_ZONES,
  type TeamTimeZone,
} from './metrics/team-zone';
import { envTimeZone } from './pm/metrics-env';
import { readSettingsRow, type SettingsRow, upsertSettingsRow } from './settings.core';

/** What the panel shows: Admin's choice (null = bawaan), the zone used when none is chosen, and the one in force. */
export type TeamTimeZoneSettings = {
  stored: TeamTimeZone | null;
  fallback: string;
  effective: string;
};

/** A stored value outside the three zones (older build, hand edit) reads as "not chosen". */
export function parseTeamTimeZone(
  row: Pick<SettingsRow, 'teamTimeZone'> | null,
): TeamTimeZone | null {
  const raw = row?.teamTimeZone ?? null;
  return isTeamTimeZone(raw) ? raw : null;
}

/** The zone in force when Admin has not chosen one. */
export function fallbackTeamTimeZone(source?: Record<string, string | undefined>): string {
  return envTimeZone(source) ?? DEFAULT_TIME_ZONE;
}

/** Validate what Admin submitted; throws an Indonesian message the API answers as 422 VALIDATION. */
export function normalizeTeamTimeZone(value: unknown): TeamTimeZone | null {
  if (value === null || value === undefined) return null;
  if (!isTeamTimeZone(value))
    throw new Error(
      `Zona waktu "${String(value)}" tidak tersedia; pilih ${TEAM_TIME_ZONES.join(', ')}.`,
    );
  return value;
}

function settingsFrom(row: SettingsRow | null): TeamTimeZoneSettings {
  const stored = parseTeamTimeZone(row);
  const fallback = fallbackTeamTimeZone();
  return { stored, fallback, effective: stored ?? fallback };
}

export async function getTeamTimeZoneSettings(): Promise<TeamTimeZoneSettings> {
  return settingsFrom(await readSettingsRow());
}

/**
 * Load the stored zone into the process slot. Called at boot and after every save. Fail-soft: if
 * the row cannot be read the slot keeps the env/default zone and the app still boots.
 */
export async function primeTeamTimeZone(): Promise<string> {
  try {
    const { effective } = await getTeamTimeZoneSettings();
    setTeamTimeZone(effective);
    return effective;
  } catch (err) {
    const fallback = fallbackTeamTimeZone();
    setTeamTimeZone(fallback);
    logger.warn({ err, fallback }, 'team time zone not readable; using fallback');
    return fallback;
  }
}

/** Store Admin's choice (null = back to bawaan) and apply it to this process at once. */
export async function upsertTeamTimeZone(value: unknown): Promise<TeamTimeZoneSettings> {
  const stored = normalizeTeamTimeZone(value);
  await upsertSettingsRow({ teamTimeZone: stored });
  const next = await getTeamTimeZoneSettings();
  setTeamTimeZone(next.effective);
  return next;
}
