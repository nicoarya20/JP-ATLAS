import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { decryptKey, encryptKey, last4, masterKeyReady } from '../../server/ai/ai.crypto';

const ENV = 'SIMPLE_PM_AI_MASTER_KEY';
const randomMaster = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
const saved = process.env[ENV];

beforeEach(() => {
  process.env[ENV] = randomMaster();
});
afterEach(() => {
  if (saved === undefined) delete process.env[ENV];
  else process.env[ENV] = saved;
});

const stored = (id: string, e: { ciphertext: string; iv: string; version: number }) => ({
  id,
  keyCiphertext: e.ciphertext,
  keyIv: e.iv,
  keyVersion: e.version,
});

describe('ai.crypto', () => {
  it('round-trips a key', async () => {
    const e = await encryptKey('slot-1', 'sk-test-abcdef');
    expect(e.ciphertext).not.toContain('sk-test');
    expect(await decryptKey(stored('slot-1', e))).toBe('sk-test-abcdef');
  });

  it('returns null for another slot id', async () => {
    const e = await encryptKey('slot-1', 'secret');
    expect(await decryptKey(stored('slot-2', e))).toBeNull();
  });

  it('returns null for another key version', async () => {
    const e = await encryptKey('slot-1', 'secret');
    expect(await decryptKey({ ...stored('slot-1', e), keyVersion: 2 })).toBeNull();
  });

  it('returns null under a different master key', async () => {
    const e = await encryptKey('slot-1', 'secret');
    process.env[ENV] = randomMaster();
    expect(await decryptKey(stored('slot-1', e))).toBeNull();
  });

  it('returns null when the row has no key', async () => {
    expect(
      await decryptKey({ id: 's', keyCiphertext: null, keyIv: null, keyVersion: 1 }),
    ).toBeNull();
  });

  it('reports a missing master key and refuses to encrypt', async () => {
    delete process.env[ENV];
    expect(masterKeyReady()).toBe(false);
    await expect(encryptKey('slot-1', 'secret')).rejects.toThrow(ENV);
  });

  it('rejects a master key that is not 32 bytes', () => {
    process.env[ENV] = Buffer.from('too-short').toString('base64');
    expect(masterKeyReady()).toBe(false);
  });

  it('uses a fresh IV for every encryption', async () => {
    const a = await encryptKey('slot-1', 'secret');
    const b = await encryptKey('slot-1', 'secret');
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it('keeps the last four characters', () => {
    expect(last4('sk-test-abcdef')).toBe('cdef');
  });
});
