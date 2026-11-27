/**
 * The team's time zone as one process-wide value (QC-09). `METRICS.TIME_ZONE` reads it, so its
 * ±40 callers follow the Admin setting without changing. Pure and env-free, like the rest of
 * `server/metrics/*`, so the browser bundle imports it too; the value lives on `globalThis`
 * because the SSR bundle carries a second copy of this module (CLAUDE.md §Build & Deploy).
 * The server primes it at boot and on every save (`server/settings-team-zone.ts`); the browser
 * gets it from the root loader (`app/root.tsx`).
 */

/** Zone used until anything else is known — the zone every date was computed in before QC-09. */
export const DEFAULT_TIME_ZONE = 'Asia/Jakarta';

/** Zones an Admin may pick, west to east; the setting refuses anything else. */
export const TEAM_TIME_ZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] as const;
export type TeamTimeZone = (typeof TEAM_TIME_ZONES)[number];

/** Short Indonesian name per zone, for the settings panel and the audit summary. */
export const TEAM_TIME_ZONE_LABELS: Record<TeamTimeZone, string> = {
  'Asia/Jakarta': 'WIB',
  'Asia/Makassar': 'WITA',
  'Asia/Jayapura': 'WIT',
};

export function isTeamTimeZone(value: unknown): value is TeamTimeZone {
  return TEAM_TIME_ZONES.includes(value as TeamTimeZone);
}

/** True for a zone `Intl` knows; an unknown IANA name makes it throw. */
export function isKnownTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    // The throw is the "unknown zone" answer itself; nothing else can fail here.
    return false;
  }
}

const SLOT = Symbol.for('simple-pm.team-time-zone');
type Slot = { [SLOT]?: string };

/** The zone set for this process, or null while nothing has been primed yet. */
export function teamTimeZoneOverride(): string | null {
  return (globalThis as Slot)[SLOT] ?? null;
}

/** The team zone now: the primed value, else `DEFAULT_TIME_ZONE`. */
export function currentTeamTimeZone(): string {
  return teamTimeZoneOverride() ?? DEFAULT_TIME_ZONE;
}

/**
 * Set the zone for this process (or this browser tab). `null` clears it; an unknown zone also
 * clears it, so a bad value can only ever fall back to the default, never break every date.
 */
export function setTeamTimeZone(zone: string | null): void {
  if (zone && isKnownTimeZone(zone)) (globalThis as Slot)[SLOT] = zone;
  else delete (globalThis as Slot)[SLOT];
}
