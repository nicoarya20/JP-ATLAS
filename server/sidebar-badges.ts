/**
 * Live counters for the /dev sidebar, one cheap aggregate per menu. Alert
 * badges (colored) flag things that need attention; info badges (gray) give a
 * sense of scale. Cached briefly because the layout loader runs on every
 * console navigation, and every source degrades to "no badge" on failure.
 */
import { sql } from 'drizzle-orm';
import { aiBadgeAlert, aiBadgeState } from './ai/ai.badge';
import { aiUsageBadge } from './ai/ai.usage.badge';
import { realUser } from './api/admin-users.query';
import { countRateLimitLastHour } from './api/analytics-ratelimits.stats.query';
import { errorsLastHour, warningsLastHour } from './api/logs';
import { keyStats } from './api-keys/query';
import { SCOPES } from './api-keys/scopes';
import { changelogOverview } from './changelog';
import { db } from './db';
import { auditLog, loginLog, post, session, user, visitLog } from './db/schema';
import { migrationStatus } from './db/schema-stats';
import { env } from './env';
import { scanFileHealth } from './file-health/file-health.scan';
import { settingsOverview } from './settings';

export type SidebarBadge = {
  value: number;
  color?: string;
  tooltip?: string;
  tone?: 'alert' | 'info';
};
export type SidebarBadges = Record<string, SidebarBadge>;

const CACHE_TTL_MS = 15_000;
const nf = new Intl.NumberFormat('id-ID');
const last24h = (col: unknown) =>
  sql<number>`count(*) filter (where ${col} >= now() - interval '24 hours')::int`;

/** Real accounts still waiting for an Admin decision (same definition as the /dashboard/users queue). */
const pendingCount = sql<number>`count(*) filter (where ${realUser} and ${user.approvalStatus} = 'pending')::int`;

/** Route of the approval queue; shared by the /dev sidebar link and the Admin menu badge. */
export const APPROVAL_QUEUE_ROUTE = '/dashboard/users';

const alert = (value: number, color: string, tooltip: string): SidebarBadge => ({
  value,
  color,
  tooltip,
  tone: 'alert',
});
const info = (value: number, tooltip: string): SidebarBadge => ({
  value,
  color: 'gray',
  tooltip,
  tone: 'info',
});

/** Run a source; on failure log nothing and fall back so navigation never breaks. */
async function safe<T>(fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    return fallback;
  }
}

type UserCounts = { total: number; banned: number; pending: number };
const NO_USERS: UserCounts = { total: 0, banned: 0, pending: 0 };

/** Pending approvals outrank "blocked" because they wait on a person; none pending keeps the old badge. */
export function usersBadge(u: UserCounts): SidebarBadge {
  if (u.pending > 0) return pendingBadge(u.pending);
  return u.banned > 0
    ? alert(u.banned, 'orange', `${nf.format(u.banned)} user sedang diblokir`)
    : info(u.total, `${nf.format(u.total)} user terdaftar`);
}

function pendingBadge(n: number): SidebarBadge {
  return alert(n, 'orange', `${nf.format(n)} akun menunggu persetujuan`);
}

async function collect(): Promise<SidebarBadges> {
  const [
    users,
    sessions,
    posts,
    keys,
    visits,
    logins,
    audits,
    blocked,
    migrations,
    files,
    settings,
    changelog,
    aiState,
    aiUsage,
  ] = await Promise.all([
    safe(NO_USERS, async () => {
      const [r] = await db
        .select({
          total: sql<number>`count(*) filter (where ${realUser})::int`,
          banned: sql<number>`count(*) filter (where ${realUser} and ${user.banned} = true)::int`,
          pending: pendingCount,
        })
        .from(user);
      return r ?? NO_USERS;
    }),
    safe({ active: 0, impersonated: 0 }, async () => {
      const [r] = await db
        .select({
          active: sql<number>`count(*) filter (where ${session.expiresAt} > now())::int`,
          impersonated: sql<number>`count(*) filter (where ${session.expiresAt} > now() and ${session.impersonatedBy} is not null)::int`,
        })
        .from(session);
      return r ?? { active: 0, impersonated: 0 };
    }),
    safe(0, async () => (await db.select({ n: last24h(post.createdAt) }).from(post))[0]?.n ?? 0),
    safe(null, () => keyStats()),
    safe(
      0,
      async () => (await db.select({ n: last24h(visitLog.createdAt) }).from(visitLog))[0]?.n ?? 0,
    ),
    safe(
      0,
      async () => (await db.select({ n: last24h(loginLog.createdAt) }).from(loginLog))[0]?.n ?? 0,
    ),
    safe(
      0,
      async () => (await db.select({ n: last24h(auditLog.createdAt) }).from(auditLog))[0]?.n ?? 0,
    ),
    safe(0, () => countRateLimitLastHour()),
    safe(null, () => migrationStatus()),
    safe(null, () => scanFileHealth().then((r) => (r.available ? r.summary : null))),
    safe(null, () => settingsOverview()),
    safe(null, () => changelogOverview()),
    safe(null, () => aiBadgeState()),
    safe(null, () => aiUsageBadge()),
  ]);
  const errors = errorsLastHour();
  const warnings = warningsLastHour();
  const settingsIssues = settings
    ? [
        !settings.rateLimit.effective.enabled && 'rate limit nonaktif',
        settings.maintenance.enabled && 'mode maintenance aktif',
        !(
          settings.retention.visitDays ||
          settings.retention.loginDays ||
          settings.retention.rateLimitDays ||
          settings.retention.auditDays ||
          settings.retention.apiUsageDays
        ) && 'retensi log belum diatur',
        !settings.settings.emailAuthEnabled &&
          !settings.runtime.googleAuthConfigured &&
          'tidak ada cara masuk',
      ].filter((x): x is string => Boolean(x))
    : [];

  const badges: SidebarBadges = {
    '/dev/users': usersBadge(users),
    '/dev/sessions':
      sessions.impersonated > 0
        ? alert(
            sessions.impersonated,
            'orange',
            `${nf.format(sessions.impersonated)} sesi impersonasi sedang berjalan`,
          )
        : info(
            sessions.active,
            `${nf.format(sessions.active)} sesi aktif (perangkat yang sedang masuk)`,
          ),
    '/dev/posts': info(posts, `${nf.format(posts)} post baru dalam 24 jam`),
    // Scale, not a to-do: how wide the documented API surface is. The page itself
    // shows far fewer operations — the spec is filtered down to the key you load.
    '/dev/openapi': info(
      SCOPES.length,
      `${nf.format(SCOPES.length)} scope API — spec yang tampil disaring per API key`,
    ),
    '/dev/visits': info(visits, `${nf.format(visits)} kunjungan dalam 24 jam`),
    '/dev/login-logs': info(logins, `${nf.format(logins)} login dalam 24 jam`),
    '/dev/audit': info(audits, `${nf.format(audits)} aksi admin tercatat dalam 24 jam`),
    '/dev/rate-limit-logs': alert(
      blocked,
      'red',
      `${nf.format(blocked)} episode pemblokiran IP dalam 1 jam terakhir`,
    ),
    '/dev/server-logs':
      errors > 0
        ? alert(errors, 'red', `${nf.format(errors)} error dalam 1 jam terakhir`)
        : alert(warnings, 'yellow', `${nf.format(warnings)} warning dalam 1 jam terakhir`),
    '/dev/settings': settingsIssues.length
      ? alert(settingsIssues.length, 'orange', `Perlu perhatian: ${settingsIssues.join(', ')}`)
      : info(0, 'Tidak ada pengaturan yang perlu perhatian'),
    '/dev/tools': alert(
      env.MCP_ADMIN_TOKEN ? 1 : 0,
      'orange',
      'Token MCP bersama (MCP_ADMIN_TOKEN) masih aktif — pindah ke API key ber-scope mcp lalu hapus env-nya',
    ),
  };
  const aiAlert = aiState ? aiBadgeAlert(aiState) : null;
  if (aiAlert) badges['/dev/ai'] = alert(aiAlert.value, 'red', aiAlert.tooltip);
  if (aiUsage) badges['/dev/ai-usage'] = aiUsage;
  // Same count feeds the "Antrean persetujuan" link in the /dev "Area lain" menu; no extra query.
  if (users.pending > 0) badges[APPROVAL_QUEUE_ROUTE] = pendingBadge(users.pending);
  if (keys)
    badges['/dev/api-keys'] =
      keys.expiringSoon > 0
        ? alert(
            keys.expiringSoon,
            'yellow',
            `${nf.format(keys.expiringSoon)} API key berakhir dalam ${keys.expiringSoonDays} hari`,
          )
        : info(
            keys.active,
            `${nf.format(keys.active)} API key aktif · ${nf.format(keys.usage24h)} request 24 jam`,
          );
  if (migrations)
    badges['/dev/db-schema'] = alert(
      migrations.pending,
      'red',
      `${nf.format(migrations.pending)} migrasi belum diterapkan (${migrations.applied}/${migrations.journal})`,
    );
  if (files)
    badges['/dev/file-health'] = alert(
      files.over,
      'yellow',
      `${nf.format(files.over)} file melewati limit baris${files.danger ? ` · ${nf.format(files.danger)} berbahaya untuk konteks agent` : ''}`,
    );
  if (changelog?.available)
    badges['/dev/changelog'] = !changelog.currentHasEntry
      ? alert(1, 'yellow', `Versi ${changelog.currentVersion} belum punya entry di CHANGELOG.md`)
      : info(
          changelog.unreleasedCount,
          `${nf.format(changelog.unreleasedCount)} perubahan belum dirilis`,
        );
  return badges;
}

let cache: { at: number; value: Promise<SidebarBadges> } | null = null;

/** Badges keyed by route. Shared across requests for CACHE_TTL_MS; `fresh` bypasses the cache. */
export function devSidebarBadges(opts: { fresh?: boolean } = {}): Promise<SidebarBadges> {
  const now = Date.now();
  if (!opts.fresh && cache && now - cache.at < CACHE_TTL_MS) return cache.value;
  const value = collect().catch(() => ({}) as SidebarBadges);
  cache = { at: now, value };
  return value;
}

/**
 * Badges for the Admin sidebar (/dashboard/users). Runs only the pending count, never the /dev
 * sources, and is not cached: an Admin approves from that page and the badge must drop at once.
 * Fails soft: any error means no badge and navigation keeps working.
 */
export async function adminSidebarBadges(): Promise<SidebarBadges> {
  const pending = await safe(0, async () => {
    const [r] = await db.select({ n: pendingCount }).from(user);
    return r?.n ?? 0;
  });
  return pending > 0 ? { [APPROVAL_QUEUE_ROUTE]: pendingBadge(pending) } : {};
}
