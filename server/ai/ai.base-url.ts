/**
 * SSRF guard for AI provider base URLs. Cloud metadata and link-local addresses are always refused;
 * loopback and private ranges (Ollama on localhost or the LAN) only when `SIMPLE_PM_AI_ALLOW_PRIVATE_URL=true`.
 * Hostnames are resolved and every returned address is checked.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export type BaseUrlCheck = { ok: true } | { ok: false; code: string; reason: string };
export type Resolver = (hostname: string) => Promise<string[]>;
type Options = { allowPrivate: boolean; resolve?: Resolver };
type Class = 'public' | 'private' | 'blocked';

const BLOCKED_HOSTS = new Set(['metadata.google.internal', 'fd00:ec2::254']);

/** True when the operator allowed private and loopback provider URLs (needed for Ollama). */
export function allowPrivateUrls(): boolean {
  return process.env.SIMPLE_PM_AI_ALLOW_PRIVATE_URL === 'true';
}

const defaultResolve: Resolver = async (hostname) =>
  (await lookup(hostname, { all: true })).map((a) => a.address);

function classifyV4(ip: string): Class {
  const [a, b] = ip.split('.').map(Number) as [number, number];
  if (a === 0 || (a === 169 && b === 254)) return 'blocked';
  if (a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
    return 'private';
  }
  return 'public';
}

function classifyV6(raw: string): Class {
  const ip = raw.toLowerCase();
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped?.[1]) return classifyV4(mapped[1]);
  if (ip === '::' || ip === 'fd00:ec2::254' || /^fe[89ab]/.test(ip)) return 'blocked';
  if (ip === '::1' || /^f[cd]/.test(ip)) return 'private';
  return 'public';
}

function classify(address: string): Class {
  return isIP(address) === 6 ? classifyV6(address) : classifyV4(address);
}

const fail = (code: string, reason: string): BaseUrlCheck => ({ ok: false, code, reason });

function checkShape(url: string): { url: URL } | { error: BaseUrlCheck } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return {
      error: fail(
        'AI_BASE_URL_INVALID',
        'Alamat tidak valid. Tulis lengkap, mis. https://api.openai.com/v1.',
      ),
    };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: fail('AI_BASE_URL_SCHEME', 'Alamat harus diawali http:// atau https://.') };
  }
  if (parsed.username || parsed.password) {
    return {
      error: fail(
        'AI_BASE_URL_USERINFO',
        'Alamat tidak boleh memuat nama pengguna atau kata sandi.',
      ),
    };
  }
  if (parsed.search || parsed.hash) {
    return { error: fail('AI_BASE_URL_QUERY', 'Alamat tidak boleh memuat query atau fragment.') };
  }
  return { url: parsed };
}

/** Validates a provider base URL; returns the first problem found, in Indonesian. */
export async function checkBaseUrl(url: string, opts: Options): Promise<BaseUrlCheck> {
  const shape = checkShape(url);
  if ('error' in shape) return shape.error;
  const { protocol, hostname: rawHost } = shape.url;
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();

  if (BLOCKED_HOSTS.has(host)) {
    return fail(
      'AI_BASE_URL_BLOCKED',
      'Alamat ini dilarang karena menunjuk ke layanan metadata cloud.',
    );
  }
  let addresses: string[];
  if (isIP(host)) addresses = [host];
  else if (host === 'localhost') addresses = ['127.0.0.1'];
  else {
    try {
      addresses = await (opts.resolve ?? defaultResolve)(host);
    } catch {
      return fail(
        'AI_BASE_URL_UNRESOLVABLE',
        `Nama host ${host} tidak dapat ditemukan. Periksa penulisannya.`,
      );
    }
    if (addresses.length === 0) {
      return fail(
        'AI_BASE_URL_UNRESOLVABLE',
        `Nama host ${host} tidak dapat ditemukan. Periksa penulisannya.`,
      );
    }
  }

  const classes = addresses.map(classify);
  if (classes.includes('blocked')) {
    return fail(
      'AI_BASE_URL_BLOCKED',
      'Alamat ini dilarang karena menunjuk ke alamat link-local atau metadata.',
    );
  }
  if (classes.includes('private') && !opts.allowPrivate) {
    return fail(
      'AI_BASE_URL_PRIVATE',
      'Alamat jaringan internal tidak diizinkan. Setel SIMPLE_PM_AI_ALLOW_PRIVATE_URL=true bila memang untuk Ollama lokal.',
    );
  }
  if (protocol === 'http:' && !opts.allowPrivate) {
    return fail('AI_BASE_URL_HTTPS', 'Alamat publik wajib memakai https://.');
  }
  return { ok: true };
}
