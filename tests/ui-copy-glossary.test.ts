import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { Glob } from 'bun';

// Indonesian UI copy follows the Microsoft/Google glossary and addresses people as "Anda".
// This guard reads the string literals and JSX text of the copy files and of the files the copy
// cleanup touched, and fails when an English or informal term comes back. Code identifiers, route
// paths, comments and the /dev ops pages are out of scope.
const ROOT = path.join(import.meta.dir, '..');

const COPY_FILES = [
  'app/components/UserMenu.tsx',
  'app/components/account/HoldShell.tsx',
  'app/components/admin/settings/akses-masuk.panel.tsx',
  'app/components/admin/settings/fitur.panel.tsx',
  'app/components/admin/settings/identitas.panel.tsx',
  'app/components/admin/settings/pengumuman.panel.tsx',
  'app/components/admin/settings/settings.tabs.ts',
  'app/components/admin/settings/zona-waktu.card.tsx',
  'app/components/assistant/assistant-labels.ts',
  'app/components/events/OutcomeCard.tsx',
  'app/components/events/OutcomesStep.tsx',
  'app/components/events/useOutcomesStep.ts',
  'app/components/frame/QuickCreateMenu.tsx',
  'app/components/login/LoginForm.tsx',
  'app/components/openapi/CurlSnippet.tsx',
  'app/components/openapi/SpecSummary.tsx',
  'app/components/profile/PasswordCard.tsx',
  'app/components/settings/FeatureFlagsCard.tsx',
  'app/components/users/InvitationPanel.tsx',
  'app/components/users/PendingApprovalList.tsx',
  'app/components/users/RejectReasonForm.tsx',
  'app/components/users/UserDetailDrawer.tsx',
  'app/components/users/UserFilters.tsx',
  'app/components/users/useInvitationActions.tsx',
  'app/components/visits/VisitStatsCards.tsx',
  'app/lib/app-nav.ts',
  'app/lib/http.ts',
  'app/lib/login-mode.ts',
  'app/lib/openapi-client.ts',
  'app/lib/profile-api.ts',
  'app/lib/trash-view.ts',
  'app/routes/app/event-new.tsx',
  'app/routes/app/events.tsx',
  'app/routes/app/inbox.tsx',
  'server/access/decision.ts',
  'server/account/delete-guard.ts',
  'server/account/gate.ts',
  'server/ai/task-draft.limits.ts',
  'server/api/app-inbox.ts',
  'server/audit.admin.ts',
  'server/event/events.notes.ts',
  'server/features.catalog.ts',
  'server/guard.ts',
  'server/leave/leave.validate.ts',
  'server/pm/errors.ts',
  'server/project/member.service.ts',
];

/** Every `*.copy.ts` under app/ is scanned too, so a new copy file is covered without editing this list. */
async function copyGlob(): Promise<string[]> {
  const found: string[] = [];
  for await (const f of new Glob('app/**/*.copy.ts').scan({ cwd: ROOT })) found.push(f);
  for await (const f of new Glob('app/i18n/*.id.ts').scan({ cwd: ROOT })) found.push(f);
  return found.sort();
}

type Rule = { name: string; re: RegExp; allow?: RegExp };

// Pronoun forms removed in favour of "Anda". `-mu` suffixes are listed, so "muat" or "umum" never match.
const SUFFIX_MU = '(?:akun|tugas|tulisan|pekerjaan|catatan|atasan|diri|oleh|menambahkan)mu';

const RULES: Rule[] = [
  { name: 'informal pronoun "kamu"', re: /\bkamu\b/i },
  { name: 'pronoun suffix "-mu"', re: new RegExp(`\\b${SUFFIX_MU}\\b`, 'i') },
  { name: 'toggle label Hidup/Mati/Nyala (use Aktif/Nonaktif)', re: /^(?:Hidup|Mati|Nyala)$/ },
  { name: 'toggle phrase "Nyala =" / "Mati ="', re: /\b(?:Nyala|Mati) =/ },
  { name: '"Hidupkan atau matikan" (use Aktifkan atau nonaktifkan)', re: /Hidupkan atau matikan/i },
  { name: 'English "Inbox" (use Kotak masuk)', re: /\bInbox\b/ },
  { name: 'English "Events" / "Event" (use Acara)', re: /\bEvents?\b/ },
  { name: 'English "Password" (use Kata sandi)', re: /\bPassword\b/ },
  { name: 'English "password" in prose (use kata sandi)', re: /\S\s+password\b|\bpassword\s+\S/i },
  { name: '"Ganti password"', re: /Ganti password/i },
  { name: '"Login terakhir" (use Masuk terakhir)', re: /Login terakhir/ },
  { name: 'standalone "Login" label (use Masuk)', re: /^Login$|^Login tidak/ },
  { name: '"Nomor HP" / "HP" label (use Nomor ponsel / Ponsel)', re: /\bNomor HP\b|^HP$/ },
  { name: '"Setelan" (use Pengaturan)', re: /\bSetelan\b/ },
  { name: '"Notifikasi" menu text (use Pemberitahuan)', re: /\bNotifikasi\b/ },
];

// Literals that are code, not copy: they may legitimately hold a banned word.
const ALLOW = [
  /^(?:current|new)-password$/,
  /^[a-z][\w-]*$/, // lowercase identifiers and attribute values
  /^[\w./~@-]*\/[\w./~@-]*$/, // import specifiers and route paths
];

/** Drops block and line comments so prose in docblocks is never read as copy. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const JSX_TEXT = />([^<>{}\n]*[A-Za-z][^<>{}\n]*)</g;

/** String literals (without `${…}` parts) and JSX text lines of one source file. */
export function copyStrings(src: string): string[] {
  const code = stripComments(src);
  const out: string[] = [];
  for (const m of code.matchAll(LITERAL)) {
    const inner = m[0].slice(1, -1).replace(/\$\{[^}]*\}/g, ' ');
    out.push(inner.trim());
  }
  for (const m of code.matchAll(JSX_TEXT)) out.push((m[1] ?? '').trim());
  return out.filter((s) => s.length > 0 && !ALLOW.some((a) => a.test(s)));
}

export function findViolations(src: string): string[] {
  const hits: string[] = [];
  for (const s of copyStrings(src))
    for (const r of RULES) if (r.re.test(s) && !r.allow?.test(s)) hits.push(`${r.name}: "${s}"`);
  return hits;
}

describe('copyStrings / findViolations (the scanner itself)', () => {
  test('flags the informal and English forms that were removed', () => {
    const bad = [
      "const a = 'Kamu akan keluar'",
      "const a = 'akunmu sendiri'",
      "const a = 'Hidup'",
      "const a = 'Inbox baru'",
      "const a = 'Event baru'",
      "const a = 'Ganti password'",
      "const a = 'Login terakhir'",
      "const a = 'Nomor HP'",
      "const a = 'Setelan organisasi'",
      'const a = <Text>Password saat ini</Text>',
    ];
    for (const src of bad) expect(findViolations(src).length).toBeGreaterThan(0);
  });

  test('accepts the standard terms and does not trip on words that merely contain "mu"', () => {
    const good = [
      "const a = 'Anda akan keluar dari akun ini'",
      "const a = 'Aktif'",
      "const a = 'Kotak masuk'",
      "const a = 'Acara baru'",
      "const a = 'Ubah kata sandi'",
      "const a = 'Memuat daftar, mulai dari yang umum, lalu temukan'",
      "const a = '/app/inbox'",
      "const a = 'new-password'",
      '// Kamu di komentar tidak dihitung\nconst a = 1;',
    ];
    for (const src of good) expect(findViolations(src)).toEqual([]);
  });

  test('keeps "Buang perubahan" legal (discard changes) and skips interpolated parts', () => {
    expect(findViolations("const a = 'Buang perubahan'")).toEqual([]);
    const interpolated = ['const a = `', '$', '{event} dan ', '$', '{inbox}`'].join('');
    expect(findViolations(interpolated)).toEqual([]);
  });
});

describe('Indonesian UI glossary', () => {
  test('copy files use Anda and the standard terms', async () => {
    const files = [...new Set([...(await copyGlob()), ...COPY_FILES])];
    expect(files.length).toBeGreaterThan(COPY_FILES.length - 1);
    const problems: string[] = [];
    for (const rel of files) {
      const src = await Bun.file(path.join(ROOT, rel)).text();
      for (const v of findViolations(src)) problems.push(`${rel} -> ${v}`);
    }
    expect(problems).toEqual([]);
  });

  test('the dismiss action on a meeting suggestion is "Abaikan", never "Buang"', async () => {
    const rel = 'app/i18n/eventOutcomes.id.ts';
    const src = await Bun.file(path.join(ROOT, rel)).text();
    expect(src).toContain("discard: 'Abaikan'");
    expect(copyStrings(src).some((s) => /\bBuang\b|\bdibuang\b|\bDibuang\b/.test(s))).toBe(false);
  });

  test('sign-out confirmation text lives in one place', async () => {
    for (const rel of ['app/components/UserMenu.tsx', 'app/components/account/HoldShell.tsx']) {
      const src = await Bun.file(path.join(ROOT, rel)).text();
      expect(src).toContain('SIGN_OUT_COPY');
      expect(src).not.toContain('akan keluar dari akun ini');
    }
  });
});
