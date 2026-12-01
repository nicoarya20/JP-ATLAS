/**
 * Audit trail for privileged console actions. Every mutating admin/settings
 * endpoint calls `audit()`; writes are best-effort (logged, never thrown) so a
 * failing audit insert can never block the action itself.
 */
import { db } from './db';
import { auditLog } from './db/schema';
import { logger } from './logger';
import { resolveClientIp } from './middleware/client-ip';

export const AUDIT_ACTIONS = {
  USER_ROLE_SET: 'user.role.set',
  USER_BAN: 'user.ban',
  USER_UNBAN: 'user.unban',
  USER_DELETE: 'user.delete',
  USER_IMPERSONATE: 'user.impersonate',
  USER_APPROVE: 'user.approve',
  USER_REJECT: 'user.reject',
  // An Admin switches off the account of someone who left (P11 AD-16): a permanent ban, by name.
  USER_DEACTIVATE: 'user.deactivate',
  INVITATION_CREATE: 'invitation.create',
  INVITATION_REVOKE: 'invitation.revoke',
  INVITATION_USE: 'invitation.use',
  SESSION_REVOKE: 'session.revoke',
  SETTINGS_AUTH_UPDATE: 'settings.auth.update',
  SETTINGS_RATE_LIMIT_UPDATE: 'settings.rate_limit.update',
  SETTINGS_RATE_LIMIT_RESET: 'settings.rate_limit.reset',
  LOGS_PURGE: 'logs.purge',
  LOGS_DELETE: 'logs.delete',
  LOGS_RETENTION: 'logs.retention',
  SETTINGS_RETENTION_UPDATE: 'settings.retention.update',
  SETTINGS_MAINTENANCE_UPDATE: 'settings.maintenance.update',
  SETTINGS_FEATURES_UPDATE: 'settings.features.update',
  SETTINGS_BRANDING_UPDATE: 'settings.branding.update',
  SETTINGS_ANNOUNCEMENT_UPDATE: 'settings.announcement.update',
  SETTINGS_ACCESS_POLICY_UPDATE: 'settings.access_policy.update',
  SETTINGS_TEAM_TIME_ZONE_UPDATE: 'settings.team_time_zone.update',
  SETTINGS_TEAM_NOTIFICATIONS_UPDATE: 'settings.team_notifications.update',
  SETTINGS_DEMO_UPDATE: 'settings.demo.update',
  OPS_RESET: 'ops.reset',
  POST_UPDATE: 'post.update',
  POST_DELETE: 'post.delete',
  APIKEY_CREATE: 'apikey.create',
  APIKEY_UPDATE: 'apikey.update',
  APIKEY_ROTATE: 'apikey.rotate',
  APIKEY_REVOKE: 'apikey.revoke',
  APIKEY_DELETE: 'apikey.delete',
  PROJECT_TRASH: 'project.trash',
  PROJECT_RESTORE: 'project.restore',
  TASK_TRASH: 'task.trash',
  TASK_RESTORE: 'task.restore',
  EVENT_TRASH: 'event.trash',
  EVENT_RESTORE: 'event.restore',
  // The manager's manual project condition (S5a): set or cleared by hand, session only.
  PROJECT_CONDITION_SET: 'project.condition.set',
  PROJECT_CONDITION_CLEAR: 'project.condition.clear',
  // An Admin hands a project to another Pengelola from /dashboard/projects (P11 AD-13); session only.
  PROJECT_MANAGER_SET: 'project.manager.set',
  // Permanent delete by an Admin; `trash.retention` is the same thing done by the purge job.
  TRASH_PURGE: 'trash.purge',
  TRASH_RETENTION: 'trash.retention',
  // Leave: an Admin writes somebody's availability down or ends it (P14 D3). The four actions of
  // the old approval flow left with it in CU-03 — nothing decides or withdraws a request any more.
  LEAVE_SET: 'leave.set',
  LEAVE_CLEAR: 'leave.clear',
  // CSV export from Pengaturan (P11 AD-10); the entry records the kind and the row count, never a row.
  DATA_EXPORT: 'data.export',
  // AI provider slots of /dev/ai; the meta holds feature, adapter, host and model, never a key.
  AI_PROVIDER_UPDATE: 'ai_provider.update',
  AI_PROVIDER_DELETE: 'ai_provider.delete',
  AI_PROVIDER_TEST: 'ai_provider.test',
  // AI model prices and the AI policy row of /dev/ai-usage (Phase B).
  AI_PRICE_UPDATE: 'ai_price.update',
  AI_POLICY_UPDATE: 'ai_policy.update',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export type AuditTargetType =
  | 'user'
  | 'session'
  | 'settings'
  | 'logs'
  | 'post'
  | 'apikey'
  | 'invitation'
  | 'project'
  | 'task'
  | 'event'
  | 'leave'
  | 'ai_provider'
  // `trash` is the retention sweep itself: an entry that covers several rows, not one record.
  | 'trash';

export type AuditInput = {
  actor: { id: string; email?: string | null } | null;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId?: string | null;
  summary: string;
  meta?: Record<string, unknown>;
  /** Request headers for IP / user agent (optional for hook-originated entries). */
  headers?: Headers | null;
};

const MAX_UA = 512;

const FK_VIOLATION = '23503';

function isFkViolation(err: unknown): boolean {
  const cause = (err as { cause?: { code?: string }; code?: string }) ?? {};
  return cause.code === FK_VIOLATION || cause.cause?.code === FK_VIOLATION;
}

export async function audit(input: AuditInput): Promise<void> {
  const row = {
    actorId: input.actor?.id ?? null,
    actorEmail: input.actor?.email ?? null,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    summary: input.summary,
    meta: input.meta ?? null,
    ip: input.headers ? resolveClientIp(input.headers) : null,
    userAgent: input.headers?.get('user-agent')?.slice(0, MAX_UA) ?? null,
  };
  try {
    await db.insert(auditLog).values(row);
  } catch (err) {
    // Actor row already gone (deleted between action and write) or an
    // unknown id: keep the entry with the email snapshot instead of dropping it.
    if (isFkViolation(err) && row.actorId) {
      try {
        await db.insert(auditLog).values({ ...row, actorId: null });
        return;
      } catch (retryErr) {
        logger.warn({ err: retryErr, action: input.action }, 'failed to write audit_log');
        return;
      }
    }
    logger.warn({ err, action: input.action }, 'failed to write audit_log');
  }
}
