/**
 * Scope catalog for API keys. Every key stores its scopes in the plugin's
 * `permissions` column as { scope: [...] }; every API route maps to at most one
 * required scope. Routes without a scope (auth, key management, MCP for now)
 * are never reachable with a key.
 */
import { isAdminRole, normalizeRole, ROLES, type Role } from '../permissions';
import { isPmKeyDenied } from './scopes.pm';

export type Scope = (typeof SCOPES)[number]['id'];

export const SCOPES = [
  {
    id: 'analytics:read',
    label: 'Analytics (baca)',
    description: 'Visitor, login, rate-limit log + statistik dan export',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'analytics:write',
    label: 'Analytics (hapus)',
    description: 'Hapus / purge log analytics',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'users:read',
    label: 'Users (baca)',
    description: 'Direktori user dan statistik',
    minRole: ROLES.ADMIN,
  },
  {
    id: 'users:write',
    label: 'Users (ubah)',
    description: 'Role, ban, hapus user',
    minRole: ROLES.ADMIN,
  },
  {
    id: 'sessions:read',
    label: 'Sessions (baca)',
    description: 'Sesi aktif lintas user',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'sessions:write',
    label: 'Sessions (cabut)',
    description: 'Cabut sesi',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'posts:write',
    label: 'Posts (tulis)',
    description: 'Buat, ubah, hapus post (baca selalu publik)',
    minRole: ROLES.MEMBER,
  },
  {
    id: 'audit:read',
    label: 'Audit log (baca)',
    description: 'Jejak aksi admin',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'logs:read',
    label: 'Server logs (baca)',
    description: 'Buffer log proses',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'file-health:read',
    label: 'File health (baca)',
    description: 'Ukuran file dan risiko konteks',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'settings:read',
    label: 'Settings (baca)',
    description: 'Semua pengaturan runtime',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'settings:write',
    label: 'Settings (ubah)',
    description: 'Ubah pengaturan runtime',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'ops:read',
    label: 'Ops (baca)',
    description: 'Status proses dan katalog MCP',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'mcp',
    label: 'MCP debug server',
    description: 'Semua tool agent: log, DB, status, file health',
    minRole: ROLES.SUPER_ADMIN,
  },
  {
    id: 'me:read',
    label: 'Profil sendiri (baca)',
    description: 'Data dan riwayat login akun pemilik kunci',
    minRole: ROLES.MEMBER,
  },
  {
    id: 'app:read',
    label: 'App (baca)',
    description: 'Endpoint produk /api/app/* — baca',
    minRole: ROLES.MEMBER,
  },
  {
    id: 'app:write',
    label: 'App (tulis)',
    description: 'Endpoint produk /api/app/* — buat, ubah, hapus',
    minRole: ROLES.MEMBER,
  },
] as const;

export const SCOPE_IDS = SCOPES.map((s) => s.id) as readonly string[];

export function isScope(v: string): v is Scope {
  return SCOPE_IDS.includes(v);
}

const ROLE_RANK: Record<Role, number> = {
  member: 0,
  project_manager: 1,
  admin: 2,
  'super-admin': 3,
};

/** A key can never grant more than its owner's role allows. */
export function roleAllowsScope(role: unknown, scope: Scope): boolean {
  const def = SCOPES.find((s) => s.id === scope);
  if (!def) return false;
  return ROLE_RANK[normalizeRole(role)] >= ROLE_RANK[def.minRole];
}

export function scopesForRole(role: unknown): Scope[] {
  return SCOPES.filter((s) => roleAllowsScope(role, s.id)).map((s) => s.id);
}

const READ = new Set(['GET', 'HEAD']);

// `/api/admin/users/:id/(approve|reject|role)` and everything under `/api/admin/invitations`.
// Deliberately loose on the id segment (`.*`) so odd slashes in it can never fall through to `users:write`.
const ACCOUNT_GRANT_ROUTE =
  /^\/api\/admin\/(?:users\/.*\/(?:approve|reject|role)\/?$|invitations(?:\/|$))/i;

/**
 * `/api/admin/users/:id/(sole-manager|history)`: console-only reads (AD-16/17); any id segment, so an
 * odd one cannot fall through to `users:read`.
 */
const CONSOLE_ONLY_USER_READ = /^\/api\/admin\/users\/.*\/(?:sole-manager|history)(?:\/.*)?$/i;

function isAccountGrantRoute(pathname: string): boolean {
  return ACCOUNT_GRANT_ROUTE.test(pathname);
}

/**
 * Required scope for an API route, or null when API keys may not call it.
 * Order matters: more specific prefixes first.
 */
export function requiredScope(method: string, pathname: string): Scope | null {
  const m = method.toUpperCase();
  const read = READ.has(m);
  const p = pathname;
  if (
    p.startsWith('/api/auth/') ||
    p.startsWith('/api/api-keys') ||
    // Provider slots hold encrypted third-party keys: session-only, super-admin, no API key ever.
    p.startsWith('/api/ai-providers') ||
    p.startsWith('/api/me/api-keys')
  )
    return null;
  // The deny list first (D10): session-only routes are refused before any prefix rule can hand them
  // a scope. It has to come before the generic `/api/admin/users` rule, not only before `app:*`.
  if (isPmKeyDenied(m, p)) return null;
  // MCP is a JSON-RPC endpoint: every method needs the mcp scope.
  if (p.startsWith('/api/mcp')) return 'mcp';
  if (p === '/api/settings' || p === '/api/settings/')
    return read ? 'settings:read' : 'settings:write';
  if (p.startsWith('/api/settings')) return read ? 'settings:read' : 'settings:write';
  if (p.startsWith('/api/analytics/purge')) return 'analytics:write';
  if (p.startsWith('/api/analytics')) return read ? 'analytics:read' : 'analytics:write';
  // An API key may never approve, reject, re-role or invite accounts (K-7): that would let a leaked
  // key mint access. Matched before the generic users rule below, whatever the method.
  if (isAccountGrantRoute(p)) return null;
  // The role matrix is a view of the settings, not of the user directory, and it is read-only:
  // a key may read it with `settings:read`, and no method may ever write it.
  if (p.startsWith('/api/admin/permissions-matrix')) return read ? 'settings:read' : null;
  // Bulk CSV export of the whole directory (P11 §5): no scope may reach it, whatever the method.
  if (p.startsWith('/api/admin/export')) return null;
  // The Admin Beranda summary (P11 AD-14) is a read-only view across the admin console (users,
  // projects, tasks, events, audit); no single resource scope fits, so it rides the admin console's
  // cross-cutting read scope `settings:read` (the same one the role matrix uses), and never writes.
  if (p.startsWith('/api/admin/overview')) return read ? 'settings:read' : null;
  // The Admin activity reading (P11 AD-18) is a console-only, PII-masked human view: session only,
  // no scope may reach it, like the export beside it.
  if (p.startsWith('/api/admin/activity')) return null;
  // The Admin project console (P11 AD-11..AD-13) is a management view, not a data feed: no scope
  // reaches it, and handing a project to another Pengelola is also in PM_KEY_DENY. Session only.
  if (p.startsWith('/api/admin/projects')) return null;
  // The sole-manager pre-check (P11 AD-17) lists the projects a person alone manages, a slice of the
  // project console above; the per-person history (AD-16) is a slice of the activity reading. Both
  // are session only as well, never under `users:read`.
  if (CONSOLE_ONLY_USER_READ.test(p)) return null;
  if (p.startsWith('/api/admin/users')) return read ? 'users:read' : 'users:write';
  if (p.startsWith('/api/sessions')) return read ? 'sessions:read' : 'sessions:write';
  if (p.startsWith('/api/audit')) return read ? 'audit:read' : null;
  if (p.startsWith('/api/logs')) return read ? 'logs:read' : null;
  if (p.startsWith('/api/file-health')) return read ? 'file-health:read' : null;
  if (p.startsWith('/api/ops/reset')) return null;
  if (p.startsWith('/api/ops')) return read ? 'ops:read' : null;
  if (p.startsWith('/api/me')) return read ? 'me:read' : null;
  // The assistant (D2) streams answers over a session and reads the caller's own data: no scope
  // may reach it, whatever the method. Must stay before the generic `/api/app/` rule below.
  if (p === '/api/app/assistant' || p.startsWith('/api/app/assistant/')) return null;
  // POST /api/app/tasks/draft (AI draft, A1) lands here on purpose: it saves nothing but spends the
  // provider quota, so a read-only key must not reach it. Its per-user rate limit applies to keys too.
  if (p.startsWith('/api/app/') || p === '/api/app') return read ? 'app:read' : 'app:write';
  if (p.startsWith('/api/posts')) return read ? null : 'posts:write';
  return null;
}

/**
 * Public reads (e.g. GET /api/posts, /api/hello, /api/version) need no scope but may still carry a key for tracking.
 * /api/openapi.json is listed so any valid key passes the plugin; its handler then rejects callers without a key.
 * /api/docs(+/json) is the dev-only Scalar UI (see api/docs.ts): no key needed, so a key-bearing caller must
 * not be refused 403 by the plugin.
 */
export function isPublicRead(method: string, pathname: string): boolean {
  return (
    READ.has(method.toUpperCase()) &&
    (pathname.startsWith('/api/posts') ||
      pathname.startsWith('/api/storage/avatars/') ||
      pathname === '/api/hello' ||
      pathname === '/api/version' ||
      pathname === '/api/openapi.json' ||
      pathname === '/api/docs' ||
      pathname === '/api/docs/json')
  );
}

export function isAdminScope(scope: Scope): boolean {
  const def = SCOPES.find((s) => s.id === scope);
  return def ? isAdminRole(def.minRole) : false;
}
