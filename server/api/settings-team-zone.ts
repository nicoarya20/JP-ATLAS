/**
 * Team time zone (QC-09, ADR 0006): GET/PUT `/api/settings/team-time-zone`. Admin and super-admin
 * may read and write it — it is an organisation fact like branding (AD-03), not a technical switch.
 * Nested in settingsOpsApi, so these inherit the `/settings` prefix. Writing is refused while
 * impersonating (AD-03 boundary 4): it moves "today" for everyone.
 */
import { Elysia, t } from 'elysia';
import { AUDIT_ACTIONS, audit } from '../audit';
import { requireAnyRole } from '../guard';
import { TEAM_TIME_ZONE_LABELS, TEAM_TIME_ZONES } from '../metrics/team-zone';
import { ROLES } from '../permissions';
import { fail } from '../pm/respond';
import {
  getTeamTimeZoneSettings,
  normalizeTeamTimeZone,
  upsertTeamTimeZone,
} from '../settings-team-zone';

const ADMINS = [ROLES.ADMIN, ROLES.SUPER_ADMIN];
/** Longest IANA name is ~32 chars; the cap only bounds what reaches the validator. */
const ZONE_MAX_LENGTH = 64;

/**
 * `zone` is a free string on purpose, like the sign-in policy's role: an unknown zone reaches
 * `normalizeTeamTimeZone` and is refused with a message naming the three choices, not a bare 422.
 */
const TeamTimeZoneBody = t.Object({
  zone: t.Nullable(t.String({ maxLength: ZONE_MAX_LENGTH })),
});

export const settingsTeamZoneApi = new Elysia()
  .get('/team-time-zone', async ({ request }) => {
    await requireAnyRole(request, ADMINS);
    return { ...(await getTeamTimeZoneSettings()), options: TEAM_TIME_ZONES };
  })
  .put(
    '/team-time-zone',
    async ({ request, body, status }) => {
      const actor = await requireAnyRole(request, ADMINS);
      if (actor.impersonatedBy) return fail(status, 'IMPERSONATING');
      let zone: ReturnType<typeof normalizeTeamTimeZone>;
      try {
        zone = normalizeTeamTimeZone(body.zone);
      } catch (err) {
        // Refused: a zone outside WIB/WITA/WIT, with the Indonesian message naming the three.
        return fail(status, 'VALIDATION', { error: (err as Error).message });
      }
      const saved = await upsertTeamTimeZone(zone);
      const label = saved.stored ? TEAM_TIME_ZONE_LABELS[saved.stored] : 'bawaan';
      void audit({
        actor: actor.user,
        headers: request.headers,
        action: AUDIT_ACTIONS.SETTINGS_TEAM_TIME_ZONE_UPDATE,
        targetType: 'settings',
        targetId: 'team-time-zone',
        summary: `Zona waktu tim diubah ke ${label} (${saved.effective})`,
        meta: body,
      });
      return { ...saved, options: TEAM_TIME_ZONES };
    },
    { body: TeamTimeZoneBody },
  );
