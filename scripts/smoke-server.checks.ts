/**
 * Black-box checks a running Simple PM server (script or binary) must pass.
 * Pure data + evaluator so the list is unit-tested and shared by the runner.
 */
export type SmokeCheck = {
  name: string;
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** Expected status(es). */
  status: number | number[];
  /** Substring the content-type must contain. */
  contentType?: string;
  /** Substring the body must contain. */
  bodyIncludes?: string;
  /** Header that must be present (value substring optional). */
  header?: { name: string; includes?: string };
  /** Headers of a primer request sent first; both hits must land in one already-used bucket. */
  sameBucketAs?: Record<string, string>;
};

const RATE_REMAINING = 'x-ratelimit-remaining';
const RATE_LIMIT = 'x-ratelimit-limit';
// test-only: documentation IPs. Literal x-simple-pm-client-ip (no server import here);
// tests/smoke-server.test.ts pins it to CLIENT_IP_HEADER.
const spoofHeaders = (ip: string) => ({
  'x-forwarded-for': ip,
  'x-real-ip': ip,
  'x-simple-pm-client-ip': ip,
});

export const SMOKE_CHECKS: SmokeCheck[] = [
  {
    name: 'versi build',
    path: '/api/version',
    status: 200,
    contentType: 'application/json',
    bodyIncludes: '"version"',
  },
  {
    name: 'login di root SSR',
    path: '/',
    status: 200,
    contentType: 'text/html',
    bodyIncludes: '<html',
  },
  { name: 'halaman login', path: '/login', status: 200, contentType: 'text/html' },
  {
    // Pins the cookie → theme.scale chain through the real SSR build. Mantine writes `name: value;`
    // (with a space), so the needle includes it. 1.25 = 'besar' in TEXT_SCALE (server/text-size.ts).
    name: 'ukuran teks dari cookie',
    path: '/login',
    headers: { cookie: 'mk-text-size=besar' },
    status: 200,
    contentType: 'text/html',
    bodyIncludes: '--mantine-scale: 1.25',
  },
  {
    name: 'area super-admin anonim → login',
    path: '/dev',
    status: 302,
    header: { name: 'location', includes: '/login' },
  },
  {
    // A visitor without a session must reach /login, not a 404 or a loop, from the hold page.
    name: 'waiting-anon-redirect',
    path: '/waiting',
    status: 302,
    header: { name: 'location', includes: '/login' },
  },
  ...['/app/projects', '/app/projects/new', '/app/settings', '/app/trash'].map(
    (path): SmokeCheck => ({
      // The /app loaders call requireUser first, so an anonymous visitor reaches /login (S1 gate).
      name: `halaman ${path} anonim → login`,
      path,
      status: 302,
      header: { name: 'location', includes: '/login' },
    }),
  ),
  ...['/app/tasks', '/app/tasks/new', '/app/tasks/1', '/app/tasks/1/edit'].map(
    (path): SmokeCheck => ({
      // Same gate for the S2 task pages, including the real shape of a detail and edit URL.
      name: `halaman ${path} anonim → login`,
      path,
      status: 302,
      header: { name: 'location', includes: '/login' },
    }),
  ),
  ...['/app/inbox'].map(
    (path): SmokeCheck => ({
      // The Inbox page reads the caller's own cards, so an anonymous visitor must never reach its loader.
      name: `halaman ${path} anonim → login`,
      path,
      status: 302,
      header: { name: 'location', includes: '/login' },
    }),
  ),
  ...['/app/events', '/app/events/new', '/app/events/e1'].map(
    (path): SmokeCheck => ({
      // Same gate for the Events pages (S7): list, two-stage form, and the real shape of a detail URL.
      name: `halaman ${path} anonim → login`,
      path,
      status: 302,
      header: { name: 'location', includes: '/login' },
    }),
  ),
  {
    // The person detail guards itself with requireUser (S6 layar 2), so an anonymous visitor reaches /login.
    name: 'halaman /app/team/:userId anonim → login',
    path: '/app/team/u1',
    status: 302,
    header: { name: 'location', includes: '/login' },
  },
  ...[
    '/api/app/projects',
    '/api/app/trash',
    '/api/app/tasks',
    '/api/app/events',
    // The bell polls this every 60 s, so it has its own rate-limit exemption but must still answer 401 signed out.
    '/api/app/inbox/count',
  ].map(
    (path): SmokeCheck => ({
      name: `API ${path} anonim → 401`,
      path,
      status: 401,
      contentType: 'application/json',
      bodyIncludes: '"code":"UNAUTHORIZED"',
      header: { name: 'x-request-id' },
    }),
  ),
  { name: 'favicon svg', path: '/favicon.svg', status: 200, contentType: 'image/svg+xml' },
  // The design-system font ships from public/; theme.css points its @font-face here.
  {
    name: 'font Manrope',
    path: '/fonts/Manrope-Variable.ttf',
    status: 200,
    contentType: 'font/ttf',
  },
  {
    name: 'favicon.ico → svg',
    path: '/favicon.ico',
    status: 302,
    header: { name: 'location', includes: '/favicon.svg' },
  },
  {
    name: 'probe devtools',
    path: '/.well-known/appspecific/com.chrome.devtools.json',
    status: 404,
  },
  {
    name: 'halaman 404 bermerek',
    path: '/halaman-yang-tidak-ada',
    status: 404,
    contentType: 'text/html',
    bodyIncludes: 'Halaman tidak ditemukan',
  },
  {
    name: 'API 404 JSON',
    path: '/api/tidak-ada',
    status: 404,
    contentType: 'application/json',
    bodyIncludes: '"code":"NOT_FOUND"',
    header: { name: 'x-request-id' },
  },
  {
    name: 'API method salah → 404 JSON',
    path: '/api/version',
    method: 'DELETE',
    status: 404,
    contentType: 'application/json',
  },
  {
    // The dev-only Scalar docs (api/docs.ts) must not exist in production — the
    // plugin is empty there, so the API catch-all answers the uniform JSON 404.
    // This is the security guarantee of the feature.
    name: 'docs API mati di produksi → 404',
    path: '/api/docs',
    status: 404,
    contentType: 'application/json',
    bodyIncludes: '"code":"NOT_FOUND"',
  },
  {
    name: 'Better Auth hidup',
    path: '/api/auth/get-session',
    status: 200,
    contentType: 'application/json',
  },
  {
    // The smoke server runs with NODE_ENV=production: email sign-up must be shut at the HTTP edge (R12 F1).
    name: 'auth-signup-closed',
    path: '/api/auth/sign-up/email',
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
    status: 404,
    bodyIncludes: '"code":"NOT_FOUND"',
  },
  {
    // Better Auth's admin endpoints skip our role matrix, so only impersonate/stop may pass the gate (R12 R3).
    name: 'auth-admin-closed',
    path: '/api/auth/admin/ban-user',
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
    status: 404,
    bodyIncludes: '"code":"NOT_FOUND"',
  },
  {
    name: 'auth-admin-list-closed',
    path: '/api/auth/admin/list-users',
    status: 404,
    bodyIncludes: '"code":"NOT_FOUND"',
  },
  {
    name: 'API key palsu ditolak',
    path: '/api/me/logins',
    headers: { 'x-api-key': 'sp_live_bogus' },
    status: 401,
    bodyIncludes: 'INVALID_API_KEY',
  },
  {
    name: 'MCP anonim ditolak',
    path: '/api/mcp',
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: '{}',
    status: 401,
  },
  {
    name: 'README untuk agent',
    path: '/README.md',
    status: 200,
    contentType: 'text/markdown',
    bodyIncludes: '## Untuk AI agent',
    header: { name: 'etag' },
  },
  {
    name: 'llms.txt',
    path: '/llms.txt',
    status: 200,
    contentType: 'text/plain',
    bodyIncludes: '# Simple PM',
  },
  {
    // The site root is the login screen now: its title/heading always renders, email auth or not.
    name: 'login meta di root',
    path: '/',
    status: 200,
    bodyIncludes: 'Masuk',
  },
  {
    name: 'robots.txt',
    path: '/robots.txt',
    status: 200,
    contentType: 'text/plain',
    bodyIncludes: 'Sitemap:',
  },
  {
    name: 'sitemap.xml',
    path: '/sitemap.xml',
    status: 200,
    contentType: 'application/xml',
    bodyIncludes: '<urlset',
  },
  { name: 'gambar OG', path: '/og.png', status: 200, contentType: 'image/png' },
  {
    name: 'apple-touch-icon',
    path: '/apple-touch-icon.png',
    status: 200,
    contentType: 'image/png',
  },
  {
    name: 'rate limit header',
    path: '/api/hello',
    status: 200,
    header: { name: 'x-ratelimit-limit' },
  },
  {
    // Smoke server boots without TRUSTED_PROXIES: spoofed IP headers must not open a new bucket.
    name: 'IP palsu dari klien tak tepercaya diabaikan',
    path: '/api/hello',
    headers: spoofHeaders('203.0.113.77'),
    sameBucketAs: spoofHeaders('198.51.100.77'),
    status: 200,
  },
];

export type SmokeResult = { name: string; ok: boolean; detail: string };

/** Evaluate one check against a response (body already read). */
export function evaluate(
  check: SmokeCheck,
  res: { status: number; headers: Headers; body: string; primerHeaders?: Headers },
): SmokeResult {
  const problems: string[] = [];
  if (check.sameBucketAs) {
    // Drop of 0 is allowed (sliding-window decay across a window edge); a fresh spoof-made
    // bucket would sit at exactly limit − 1, the shared one is already below it.
    const before = Number(res.primerHeaders?.get(RATE_REMAINING) ?? Number.NaN);
    const after = Number(res.headers.get(RATE_REMAINING) ?? Number.NaN);
    const limit = Number(res.headers.get(RATE_LIMIT) ?? Number.NaN);
    const drop = before - after;
    if (!(drop >= 0 && drop <= 1 && after < limit - 1))
      problems.push(
        `${RATE_REMAINING} ${before} → ${after} (limit ${limit}): bukan satu bucket bersama (bucket terpisah?)`,
      );
  }
  const expected = Array.isArray(check.status) ? check.status : [check.status];
  if (!expected.includes(res.status)) problems.push(`status ${res.status} ≠ ${expected.join('|')}`);
  const ct = res.headers.get('content-type') ?? '';
  if (check.contentType && !ct.includes(check.contentType))
    problems.push(`content-type "${ct}" tanpa "${check.contentType}"`);
  if (check.bodyIncludes && !res.body.includes(check.bodyIncludes))
    problems.push(`body tanpa "${check.bodyIncludes}"`);
  if (check.header) {
    const v = res.headers.get(check.header.name);
    if (v === null) problems.push(`header ${check.header.name} hilang`);
    else if (check.header.includes && !v.includes(check.header.includes))
      problems.push(`header ${check.header.name}="${v}" tanpa "${check.header.includes}"`);
  }
  return {
    name: check.name,
    ok: problems.length === 0,
    detail: problems.join('; ') || `${res.status}`,
  };
}

/** Run every check against a base URL; the hashed client asset is discovered from the root HTML. */
export async function runChecks(base: string, checks = SMOKE_CHECKS): Promise<SmokeResult[]> {
  const results: SmokeResult[] = [];
  for (const c of checks) {
    const send = (headers: Record<string, string> | undefined) =>
      fetch(base + c.path, {
        method: c.method ?? 'GET',
        headers,
        body: c.body,
        redirect: 'manual',
      });
    const primer = c.sameBucketAs ? await send(c.sameBucketAs) : null;
    await primer?.body?.cancel();
    const res = await send(c.headers);
    results.push(
      evaluate(c, {
        status: res.status,
        headers: res.headers,
        body: await res.text(),
        primerHeaders: primer?.headers,
      }),
    );
  }
  const html = await (await fetch(`${base}/`)).text();
  const asset = html.match(/\/assets\/[^"']+\.js/)?.[0];
  if (!asset)
    results.push({ name: 'aset client', ok: false, detail: 'tidak ada /assets/*.js di HTML' });
  else {
    const res = await fetch(base + asset);
    results.push(
      evaluate(
        {
          name: `aset client ${asset}`,
          path: asset,
          status: 200,
          contentType: 'javascript',
          header: { name: 'cache-control', includes: 'immutable' },
        },
        { status: res.status, headers: res.headers, body: '' },
      ),
    );
  }
  return results;
}
