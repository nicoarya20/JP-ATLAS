import { describe, expect, it } from 'bun:test';
import { checkBaseUrl } from '../../server/ai/ai.base-url';

const publicDns = async () => ['104.18.1.1'];
const privateDns = async () => ['10.1.2.3'];
const failDns = async () => {
  throw new Error('ENOTFOUND');
};
const strict = { allowPrivate: false, resolve: publicDns };
const lax = { allowPrivate: true, resolve: publicDns };

async function code(url: string, opts = strict) {
  const r = await checkBaseUrl(url, opts);
  return r.ok ? 'ok' : r.code;
}

describe('checkBaseUrl', () => {
  it('allows an https public URL', async () => {
    expect(await code('https://api.openai.com/v1')).toBe('ok');
  });

  it('rejects the metadata address, with or without the private flag', async () => {
    expect(await code('http://169.254.169.254/latest')).toBe('AI_BASE_URL_BLOCKED');
    expect(await code('http://169.254.169.254/latest', lax)).toBe('AI_BASE_URL_BLOCKED');
    expect(await code('https://metadata.google.internal/v1', lax)).toBe('AI_BASE_URL_BLOCKED');
    expect(await code('http://[fd00:ec2::254]/', lax)).toBe('AI_BASE_URL_BLOCKED');
    expect(await code('http://[fe80::1]/', lax)).toBe('AI_BASE_URL_BLOCKED');
    expect(await code('http://0.0.0.0/', lax)).toBe('AI_BASE_URL_BLOCKED');
  });

  it('rejects userinfo, other schemes, query and fragment', async () => {
    expect(await code('https://user:pw@api.openai.com/v1')).toBe('AI_BASE_URL_USERINFO');
    expect(await code('ftp://api.openai.com/v1')).toBe('AI_BASE_URL_SCHEME');
    expect(await code('https://api.openai.com/v1?x=1')).toBe('AI_BASE_URL_QUERY');
    expect(await code('https://api.openai.com/v1#a')).toBe('AI_BASE_URL_QUERY');
    expect(await code('not a url')).toBe('AI_BASE_URL_INVALID');
  });

  it('rejects http on a public host unless private is allowed', async () => {
    expect(await code('http://api.openai.com/v1')).toBe('AI_BASE_URL_HTTPS');
  });

  it('rejects private ranges without the flag', async () => {
    expect(await code('https://10.0.0.5/v1')).toBe('AI_BASE_URL_PRIVATE');
    expect(await code('http://192.168.1.4:11434/v1')).toBe('AI_BASE_URL_PRIVATE');
    expect(await code('http://localhost:11434/v1')).toBe('AI_BASE_URL_PRIVATE');
  });

  it('allows loopback and private ranges with the flag', async () => {
    expect(await code('http://127.0.0.1:11434/v1', lax)).toBe('ok');
    expect(await code('http://localhost:11434/v1', lax)).toBe('ok');
    expect(await code('http://172.20.0.2:11434/v1', lax)).toBe('ok');
    expect(await code('http://[::1]:11434/v1', lax)).toBe('ok');
  });

  it('blocks a hostname that resolves to a private address', async () => {
    expect(await code('https://llm.example.com/v1', { allowPrivate: false, resolve: privateDns })).toBe(
      'AI_BASE_URL_PRIVATE',
    );
  });

  it('blocks a hostname when any resolved address is link-local', async () => {
    const mixed = async () => ['104.18.1.1', '169.254.169.254'];
    expect(await code('https://llm.example.com/v1', { allowPrivate: true, resolve: mixed })).toBe(
      'AI_BASE_URL_BLOCKED',
    );
  });

  it('reports a hostname that does not resolve', async () => {
    expect(await code('https://nope.invalid/v1', { allowPrivate: false, resolve: failDns })).toBe(
      'AI_BASE_URL_UNRESOLVABLE',
    );
  });
});
