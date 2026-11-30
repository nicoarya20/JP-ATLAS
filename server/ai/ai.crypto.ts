/**
 * AES-256-GCM encryption of AI provider keys at rest. The master key comes from
 * `SIMPLE_PM_AI_MASTER_KEY` (base64 of 32 bytes), read at call time like `storageEnabled()`.
 * The AAD binds a ciphertext to its slot id and key version, so a row copied elsewhere cannot decrypt.
 */
import { logger } from '../logger';

const MASTER_KEY_ENV = 'SIMPLE_PM_AI_MASTER_KEY';
const MASTER_KEY_BYTES = 32;
const IV_BYTES = 12;
const CURRENT_KEY_VERSION = 1;
const LAST_CHARS = 4;

export type EncryptedKey = { ciphertext: string; iv: string; version: number };
export type StoredKey = {
  id: string;
  keyCiphertext: string | null;
  keyIv: string | null;
  keyVersion: number;
};

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(Buffer.from(value, 'base64'));
}

function masterKeyBytes(): Uint8Array<ArrayBuffer> | null {
  const raw = process.env[MASTER_KEY_ENV]?.trim();
  if (!raw) return null;
  const bytes = fromBase64(raw);
  return bytes.length === MASTER_KEY_BYTES ? bytes : null;
}

/** True when the master key is set and is exactly 32 bytes of base64. */
export function masterKeyReady(): boolean {
  return masterKeyBytes() !== null;
}

async function importMaster(usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  const bytes = masterKeyBytes();
  if (!bytes) {
    throw new Error(`${MASTER_KEY_ENV} belum diatur atau bukan base64 dari 32 byte`);
  }
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, [usage]);
}

function aad(slotId: string, version: number): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(`ai_provider_slot:${slotId}:v${version}`);
}

/** Encrypts a provider key for a slot with a fresh random IV; throws when the master key is missing. */
export async function encryptKey(slotId: string, plain: string): Promise<EncryptedKey> {
  const key = await importMaster('encrypt');
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  try {
    const buf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad(slotId, CURRENT_KEY_VERSION) },
      key,
      new TextEncoder().encode(plain),
    );
    return {
      ciphertext: Buffer.from(buf).toString('base64'),
      iv: Buffer.from(iv).toString('base64'),
      version: CURRENT_KEY_VERSION,
    };
  } catch (err) {
    throw new Error(
      `Gagal mengenkripsi kunci AI untuk slot ${slotId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/** Decrypts a slot's key; null when it has none or cannot be decrypted (logs the slot id only). */
export async function decryptKey(row: StoredKey): Promise<string | null> {
  if (!row.keyCiphertext || !row.keyIv) return null;
  try {
    const key = await importMaster('decrypt');
    const buf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(row.keyIv), additionalData: aad(row.id, row.keyVersion) },
      key,
      fromBase64(row.keyCiphertext),
    );
    return new TextDecoder().decode(buf);
  } catch {
    // Wrong master key, wrong slot or version, or damaged data: all look the same to the caller.
    logger.warn({ slotId: row.id }, 'ai provider key could not be decrypted');
    return null;
  }
}

/** The last four characters of a key, for showing which key is stored. */
export function last4(plain: string): string {
  return plain.slice(-LAST_CHARS);
}
