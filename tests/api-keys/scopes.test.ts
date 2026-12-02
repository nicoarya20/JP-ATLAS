import { describe, expect, it } from 'bun:test';
import {
  isPublicRead,
  requiredScope,
  roleAllowsScope,
  SCOPE_IDS,
  type Scope,
  scopesForRole,
} from '../../server/api-keys/scopes';
import { ROLES } from '../../server/permissions';

describe('requiredScope', () => {
  it('maps routes to scopes by prefix and method', () => {
    expect(requiredScope('GET', '/api/analytics/visits')).toBe('analytics:read');
    expect(requiredScope('DELETE', '/api/analytics/visits')).toBe('analytics:write');
    expect(requiredScope('DELETE', '/api/analytics/purge')).toBe('analytics:write');
    expect(requiredScope('GET', '/api/admin/users')).toBe('users:read');
    expect(requiredScope('POST', '/api/admin/users/x/ban')).toBe('users:write');
    // Provider slots hold encrypted third-party keys: no API key may ever reach them.
    for (const m of ['GET', 'PUT', 'DELETE', 'POST']) {
      expect(requiredScope(m, '/api/ai-providers')).toBeNull();
      expect(requiredScope(m, '/api/ai-providers/task_draft')).toBeNull();
      expect(requiredScope(m, '/api/ai-providers/task_draft/test')).toBeNull();
      // The speaker-separation sample test sends audio to AssemblyAI: session-only as well.
      expect(requiredScope(m, '/api/ai-providers/meeting_speakers/sample')).toBeNull();
    }
    expect(requiredScope('GET', '/api/settings')).toBe('settings:read');
    expect(requiredScope('PUT', '/api/settings/rate-limit')).toBe('settings:write');
    // AD-05/AD-06 routes ride the one /api/settings scope: reachable only by a super-admin key
    // (settings:write is level 3), never an Admin key — the session path is what AD-03 widened.
    expect(requiredScope('GET', '/api/settings/announcement')).toBe('settings:read');
    expect(requiredScope('PUT', '/api/settings/announcement')).toBe('settings:write');
    expect(requiredScope('DELETE', '/api/settings/announcement')).toBe('settings:write');
    expect(requiredScope('GET', '/api/settings/access-policy')).toBe('settings:read');
    expect(requiredScope('PUT', '/api/settings/access-policy')).toBe('settings:write');
    // QC-09: the team time zone rides the same scope (super-admin keys only).
    expect(requiredScope('GET', '/api/settings/team-time-zone')).toBe('settings:read');
    expect(requiredScope('PUT', '/api/settings/team-time-zone')).toBe('settings:write');
    expect(requiredScope('GET', '/api/settings/team-notifications')).toBe('settings:read');
    expect(requiredScope('PUT', '/api/settings/team-notifications')).toBe('settings:write');
    expect(requiredScope('POST', '/api/posts')).toBe('posts:write');
    expect(requiredScope('GET', '/api/me/logins')).toBe('me:read');
    expect(requiredScope('GET', '/api/app/whoami')).toBe('app:read');
    expect(requiredScope('POST', '/api/app/items')).toBe('app:write');
    expect(requiredScope('GET', '/api/apps')).toBeNull();
    expect(requiredScope('POST', '/api/mcp')).toBe('mcp');
    expect(requiredScope('GET', '/api/mcp')).toBe('mcp');
  });
  it('never lets an API key approve, reject, re-role or invite accounts (K-7)', () => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      for (const verb of ['approve', 'reject', 'role']) {
        expect(requiredScope(method, `/api/admin/users/u1/${verb}`)).toBeNull();
        expect(requiredScope(method, `/api/admin/users/u1/${verb}/`)).toBeNull();
      }
      expect(requiredScope(method, '/api/admin/invitations')).toBeNull();
      expect(requiredScope(method, '/api/admin/invitations/inv-1')).toBeNull();
    }
    // Odd id segments must not fall through to the generic users rule.
    expect(requiredScope('POST', '/api/admin/users//approve')).toBeNull();
    expect(requiredScope('POST', '/api/admin/users/a/b/reject')).toBeNull();
    // Neighbours keep their scope: ban/unban/delete and the directory are unchanged.
    expect(requiredScope('POST', '/api/admin/users/u1/unban')).toBe('users:write');
    expect(requiredScope('DELETE', '/api/admin/users/u1')).toBe('users:write');
    expect(requiredScope('GET', '/api/admin/users/stats')).toBe('users:read');
    expect(requiredScope('GET', '/api/admin/invitationsx')).toBeNull();
  });
  it('never lets an API key record or end somebody leave (P14 CU-03)', () => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(requiredScope(method, '/api/admin/users/u1/leave')).toBeNull();
      expect(requiredScope(method, '/api/admin/users/u1/leave/')).toBeNull();
      // An odd id segment must not fall through to the generic users rule either.
      expect(requiredScope(method, '/api/admin/users/a/b/leave')).toBeNull();
    }
    // Lookalike neighbours keep the directory scope: only `/leave` itself is cut off.
    expect(requiredScope('GET', '/api/admin/users/u1/leaves')).toBe('users:read');
    expect(requiredScope('GET', '/api/admin/users')).toBe('users:read');
  });
  it('keeps the sole-manager pre-check session only, like the project console (AD-17)', () => {
    for (const method of ['GET', 'HEAD', 'POST']) {
      expect(requiredScope(method, '/api/admin/users/u1/sole-manager')).toBeNull();
      expect(requiredScope(method, '/api/admin/users/a/b/sole-manager')).toBeNull();
    }
    expect(requiredScope('POST', '/api/admin/users/u1/ban')).toBe('users:write');
  });
  it('keeps the per-person history session only, and maps deactivate/revoke like a ban (AD-16)', () => {
    for (const method of ['GET', 'HEAD']) {
      expect(requiredScope(method, '/api/admin/users/u1/history')).toBeNull();
      expect(requiredScope(method, '/api/admin/users/a/b/history')).toBeNull();
    }
    expect(requiredScope('GET', '/api/admin/users/u1/historyx')).toBe('users:read');
    expect(requiredScope('POST', '/api/admin/users/u1/deactivate')).toBe('users:write');
    expect(requiredScope('POST', '/api/admin/users/u1/sessions/revoke')).toBe('users:write');
  });
  it('lets a key read the role matrix with settings:read, and never write it (AD-09)', () => {
    expect(requiredScope('GET', '/api/admin/permissions-matrix')).toBe('settings:read');
    expect(requiredScope('HEAD', '/api/admin/permissions-matrix')).toBe('settings:read');
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(requiredScope(method, '/api/admin/permissions-matrix')).toBeNull();
    }
    // Reading the matrix is a settings read, so only a super-admin's key can carry it.
    expect(roleAllowsScope(ROLES.ADMIN, 'settings:read')).toBe(false);
    expect(roleAllowsScope(ROLES.SUPER_ADMIN, 'settings:read')).toBe(true);
  });
  it('lets a key read the Admin Beranda summary with settings:read, and never write it (AD-14)', () => {
    expect(requiredScope('GET', '/api/admin/overview')).toBe('settings:read');
    expect(requiredScope('HEAD', '/api/admin/overview')).toBe('settings:read');
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(requiredScope(method, '/api/admin/overview')).toBeNull();
    }
    // Reading the summary is a settings read, so only a super-admin's key can carry it.
    expect(roleAllowsScope(ROLES.ADMIN, 'settings:read')).toBe(false);
    expect(roleAllowsScope(ROLES.SUPER_ADMIN, 'settings:read')).toBe(true);
  });
  it('blocks auth, key management (admin and personal), resets and unknown routes', () => {
    expect(requiredScope('POST', '/api/auth/sign-in/email')).toBeNull();
    expect(requiredScope('GET', '/api/api-keys')).toBeNull();
    expect(requiredScope('GET', '/api/me/api-keys')).toBeNull();
    expect(requiredScope('POST', '/api/me/api-keys/x/rotate')).toBeNull();
    expect(requiredScope('POST', '/api/ops/reset/limiter')).toBeNull();
    expect(requiredScope('DELETE', '/api/logs')).toBeNull();
    expect(requiredScope('GET', '/api/posts')).toBeNull();
    expect(isPublicRead('GET', '/api/posts')).toBe(true);
    expect(isPublicRead('POST', '/api/posts')).toBe(false);
    expect(isPublicRead('GET', '/api/version')).toBe(true);
    expect(requiredScope('GET', '/api/openapi.json')).toBeNull();
    expect(isPublicRead('GET', '/api/openapi.json')).toBe(true);
    expect(isPublicRead('POST', '/api/openapi.json')).toBe(false);
    // Dev-only Scalar docs (api/docs.ts): public reads so a key-bearing caller is not refused 403.
    expect(requiredScope('GET', '/api/docs')).toBeNull();
    expect(requiredScope('GET', '/api/docs/json')).toBeNull();
    expect(isPublicRead('GET', '/api/docs')).toBe(true);
    expect(isPublicRead('GET', '/api/docs/json')).toBe(true);
    expect(isPublicRead('POST', '/api/docs')).toBe(false);
    expect(requiredScope('POST', '/api/app/avatar')).toBeNull(); // session-only since S0B-19 (D10)
    expect(requiredScope('DELETE', '/api/app/avatar')).toBeNull();
    expect(isPublicRead('GET', '/api/storage/avatars/u1/a.png')).toBe(true);
    expect(isPublicRead('PUT', '/api/storage/avatars/u1/a.png')).toBe(false);
    expect(requiredScope('GET', '/api/storage/avatars/u1/a.png')).toBeNull();
    expect(requiredScope('PUT', '/api/storage/avatars/u1/a.png')).toBeNull();
    // The demo endpoints are gone (S0A-13): nothing public is left under /api/demo.
    expect(isPublicRead('GET', '/api/demo')).toBe(false);
    expect(requiredScope('GET', '/api/demo')).toBeNull();
    expect(requiredScope('POST', '/api/auth/sign-in/anonymous')).toBeNull();
  });

  it('never lets an API key bulk-export the data (P11 AD-10)', () => {
    for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      for (const kind of ['members', 'projects', 'tasks', 'anything']) {
        expect(requiredScope(method, `/api/admin/export/${kind}`)).toBeNull();
      }
      expect(requiredScope(method, '/api/admin/export')).toBeNull();
      expect(isPublicRead(method, '/api/admin/export/members')).toBe(false);
    }
    // The neighbouring directory routes keep their scope: only the export prefix is cut off.
    expect(requiredScope('GET', '/api/admin/users')).toBe('users:read');
  });

  it('never lets an API key read the Admin activity log (P11 AD-18)', () => {
    for (const method of ['GET', 'HEAD', 'POST', 'DELETE']) {
      expect(requiredScope(method, '/api/admin/activity')).toBeNull();
      expect(isPublicRead(method, '/api/admin/activity')).toBe(false);
    }
  });

  it('never lets an API key reach the Admin project console (P11 AD-11..AD-13)', () => {
    for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(requiredScope(method, '/api/admin/projects')).toBeNull();
      expect(requiredScope(method, '/api/admin/projects/p1')).toBeNull();
      expect(requiredScope(method, '/api/admin/projects/p1/manager')).toBeNull();
    }
    // The neighbouring directory routes keep their scope: only the project prefix is cut off.
    expect(requiredScope('GET', '/api/admin/users')).toBe('users:read');
  });
});

describe('role ceiling', () => {
  it('never lets a key exceed its owner role', () => {
    expect(roleAllowsScope('member', 'posts:write')).toBe(true);
    expect(roleAllowsScope('member', 'users:read')).toBe(false);
    expect(roleAllowsScope('admin', 'users:write')).toBe(true);
    expect(roleAllowsScope('admin', 'settings:write')).toBe(false);
    expect(roleAllowsScope('super-admin', 'settings:write')).toBe(true);
    expect(roleAllowsScope('admin', 'mcp')).toBe(false);
    expect(roleAllowsScope('super-admin', 'mcp')).toBe(true);
    expect(scopesForRole('member')).toEqual(['posts:write', 'me:read', 'app:read', 'app:write']);
  });

  it('treats the legacy "user" role and null as member', () => {
    expect(scopesForRole('user')).toEqual(scopesForRole('member'));
    expect(scopesForRole(null)).toEqual(scopesForRole('member'));
  });
});

// Lowest role that may hold each scope. Written out by hand (not derived from
// SCOPES) so a wrong minRole in the table fails here; a new scope fails the
// completeness check below until it is added.
const MIN_ROLE: Record<Scope, number> = {
  'analytics:read': 3,
  'analytics:write': 3,
  'users:read': 2,
  'users:write': 2,
  'sessions:read': 3,
  'sessions:write': 3,
  'posts:write': 0,
  'audit:read': 3,
  'logs:read': 3,
  'file-health:read': 3,
  'settings:read': 3,
  'settings:write': 3,
  'ops:read': 3,
  mcp: 3,
  'me:read': 0,
  'app:read': 0,
  'app:write': 0,
};
const ROLE_ORDER = [ROLES.MEMBER, ROLES.PROJECT_MANAGER, ROLES.ADMIN, ROLES.SUPER_ADMIN] as const;
const CASES = ROLE_ORDER.flatMap((role, rank) =>
  (Object.keys(MIN_ROLE) as Scope[]).map(
    (scope) => [role, scope, rank >= MIN_ROLE[scope]] as const,
  ),
);

describe('role ceiling matrix (four roles x every scope)', () => {
  it('covers every scope in the table', () => {
    expect(Object.keys(MIN_ROLE).sort()).toEqual([...SCOPE_IDS].sort());
  });

  it.each(CASES)('%s holding %s -> %p', (role, scope, allowed) => {
    expect(roleAllowsScope(role, scope)).toBe(allowed);
    expect(scopesForRole(role).includes(scope)).toBe(allowed);
  });

  it('project_manager gets no scope beyond member (no PM-only scope yet)', () => {
    expect(scopesForRole('project_manager')).toEqual(scopesForRole('member'));
  });
});

describe('PM routes denied to API keys (D10)', () => {
  it('returns null for the four deny patterns, whatever the method', () => {
    expect(requiredScope('DELETE', '/api/app/projects/p1')).toBeNull();
    expect(requiredScope('POST', '/api/app/projects/p1/members')).toBeNull();
    expect(requiredScope('PATCH', '/api/app/profile')).toBeNull();
    expect(requiredScope('POST', '/api/app/avatar')).toBeNull();
    expect(requiredScope('delete', '/api/app/projects/p1/members/u1')).toBeNull();
    expect(requiredScope('GET', '/api/app/projects/p1/members')).toBeNull();
  });
  it('keeps ordinary PM routes on app:read / app:write', () => {
    expect(requiredScope('POST', '/api/app/tasks')).toBe('app:write');
    expect(requiredScope('PATCH', '/api/app/tasks/1')).toBe('app:write');
    // "Tulis saja" calls a paid provider but changes no data; it is a POST, so a read-only key is refused (A1).
    expect(requiredScope('POST', '/api/app/tasks/draft')).toBe('app:write');
    expect(requiredScope('post', '/api/app/tasks/draft/')).toBe('app:write');
    expect(requiredScope('GET', '/api/app/projects')).toBe('app:read');
    // The list tiles' counts are a plain read in the same scope rules as the list.
    expect(requiredScope('GET', '/api/app/projects/stats')).toBe('app:read');
    expect(requiredScope('GET', '/api/app/tasks')).toBe('app:read');
    // Form options (A12) are a plain read of the kinds and phases the caller may already see, so
    // they need no entry of their own in `scopes.pm.ts`: nothing here changes data or reaches a
    // person. Only the deny list below holds `DELETE /api/app/tasks/*`.
    expect(requiredScope('GET', '/api/app/tasks/form-options')).toBe('app:read');
    expect(requiredScope('get', '/api/app/tasks/form-options/')).toBe('app:read');
    // The Orang filter search (T-06) reads names only, so a read key may call it.
    expect(requiredScope('GET', '/api/app/tasks/people')).toBe('app:read');
    // The batched first pages of "Tugas saya" (TD-03) read like GET /tasks.
    expect(requiredScope('GET', '/api/app/tasks/groups')).toBe('app:read');
    expect(requiredScope('GET', '/api/app/profile')).toBe('app:read');
    // "Minta bantuan" (H-C10) writes a comment and a manager card, nothing destructive: app:write.
    expect(requiredScope('POST', '/api/app/tasks/12/overdue/help')).toBe('app:write');
    // Team is read-only, so both routes stay on app:read (S6 M03/M04).
    expect(requiredScope('GET', '/api/app/team')).toBe('app:read');
    expect(requiredScope('GET', '/api/app/team/u1')).toBe('app:read');
  });
  // The Beranda is one read-only call: a key may read the home of its owner, and nothing writes through it.
  it('maps GET /api/app/home to app:read and refuses to write to it', () => {
    expect(requiredScope('GET', '/api/app/home')).toBe('app:read');
    expect(requiredScope('POST', '/api/app/home')).toBe('app:write');
  });
  // The Inbox routes are not destructive, so a key may read the cards of its owner and mark them
  // read; nothing here is in PM_KEY_DENY (S3 I04).
  it('maps the Inbox routes to app:read / app:write', () => {
    expect(requiredScope('GET', '/api/app/inbox')).toBe('app:read');
    expect(requiredScope('GET', '/api/app/inbox/count')).toBe('app:read');
    expect(requiredScope('POST', '/api/app/inbox/n1/read')).toBe('app:write');
    expect(requiredScope('POST', '/api/app/inbox/read-all')).toBe('app:write');
  });

  // S7 E-06 (Q-E4): a key may read and plan events, but not invite people, call a meeting off or
  // delete one — those reach a human or remove data (see `scopes.pm.ts`).
  it('returns null for the event routes that reach a guest or remove data', () => {
    expect(requiredScope('POST', '/api/app/events/e1/participants')).toBeNull();
    expect(requiredScope('delete', '/api/app/events/e1/participants/u1')).toBeNull();
    expect(requiredScope('POST', '/api/app/events/e1/cancel')).toBeNull();
    expect(requiredScope('DELETE', '/api/app/events/e1')).toBeNull();
    // The Urungkan half: restoring from the Trash is as sensitive as the delete (E-07).
    expect(requiredScope('POST', '/api/app/trash/event/e1/restore')).toBeNull();
  });

  // Leave left /api/app entirely with the approval flow (P14 CU-02); the admin routes that replace
  // it are mapped in CU-03. Nothing under /api/app/leave answers any more, so nothing is asserted.

  it('keeps the event reads, writes and minutes on app:read / app:write', () => {
    expect(requiredScope('GET', '/api/app/events')).toBe('app:read');
    // The calendar window (A9) is a query filter on the same read, not a route of its own.
    expect(requiredScope('GET', '/api/app/events/agenda')).toBe('app:read');
    expect(requiredScope('GET', '/api/app/events/people')).toBe('app:read');
    expect(requiredScope('GET', '/api/app/events/e1')).toBe('app:read');
    expect(requiredScope('POST', '/api/app/events')).toBe('app:write');
    expect(requiredScope('PATCH', '/api/app/events/e1')).toBe('app:write');
    expect(requiredScope('PUT', '/api/app/events/e1/note')).toBe('app:write');
    // Meeting photos and outcomes: reads are app:read, writes app:write (confirm and delete are session only, see scopes.pm.test.ts).
    expect(requiredScope('GET', '/api/app/events/e1/note/photos')).toBe('app:read');
    expect(requiredScope('GET', '/api/app/events/e1/note/photos/s1/image')).toBe('app:read');
    expect(requiredScope('POST', '/api/app/events/e1/note/photos')).toBe('app:write');
    expect(requiredScope('POST', '/api/app/events/e1/note/photos/s1/transcribe')).toBe('app:write');
    expect(requiredScope('GET', '/api/app/events/e1/outcomes')).toBe('app:read');
    expect(requiredScope('PATCH', '/api/app/events/e1/outcomes/o1')).toBe('app:write');
    expect(requiredScope('POST', '/api/app/events/e1/outcomes/extract')).toBe('app:write');
  });
});

describe('assistant routes are session only (D2)', () => {
  it.each([
    ['GET', '/api/app/assistant/status'],
    ['GET', '/api/app/assistant/conversations'],
    ['GET', '/api/app/assistant/conversations/c1/messages'],
    ['DELETE', '/api/app/assistant/conversations/c1'],
    ['POST', '/api/app/assistant/messages'],
    ['post', '/api/app/assistant/messages'],
  ])('%s %s needs no scope a key could hold', (m, p) => {
    expect(requiredScope(m, p)).toBeNull();
  });

  it('does not swallow a neighbouring path that merely starts with the word', () => {
    expect(requiredScope('GET', '/api/app/assistantship')).toBe('app:read');
  });
});
