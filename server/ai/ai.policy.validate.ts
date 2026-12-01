/** Validation of a PUT /api/ai-providers/policy body into an `AiPolicyPatch`. */
import { ROLES } from '../permissions';
import { AI_FEATURES } from './ai.features';
import type { AiPolicyPatch } from './ai.policy.repo';

export const RETENTION_MIN_DAYS = 1;
export const RETENTION_MAX_DAYS = 365;
export const TONE_MAX_CHARS = 500;
/** Features whose calls can have a daily limit (the assistant is limited per turn, `default` is no feature). */
export const LIMITABLE_FEATURES: string[] = AI_FEATURES.filter(
  (f) => f !== 'default' && f !== 'assistant',
);
export const POLICY_ROLES: string[] = Object.values(ROLES);

const isNonNegInt = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export type PolicyParse = { ok: true; patch: AiPolicyPatch } | { ok: false; error: string };
const bad = (error: string): PolicyParse => ({ ok: false, error });

/** Checks every provided field; unknown keys, negatives and floats are refused with an Indonesian message. */
export function parsePolicyBody(body: unknown): PolicyParse {
  if (!isRecord(body))
    return bad('Isi pengaturan batas tidak valid. Muat ulang halaman lalu coba lagi.');
  const patch: AiPolicyPatch = {};
  if ('featureDailyCalls' in body) {
    const v = body.featureDailyCalls;
    if (!isRecord(v)) return bad('Batas panggilan harian per fitur harus berupa daftar fitur.');
    const out: Record<string, number | null> = {};
    for (const [k, n] of Object.entries(v)) {
      if (!LIMITABLE_FEATURES.includes(k)) return bad(`Fitur "${k}" tidak punya batas harian.`);
      if (n !== null && !isNonNegInt(n)) {
        return bad(
          `Batas harian "${k}" harus bilangan bulat 0 atau lebih, atau kosong untuk tanpa batas.`,
        );
      }
      out[k] = n as number | null;
    }
    patch.featureDailyCalls = out;
  }
  if ('globalDailyTokenCap' in body) {
    const v = body.globalDailyTokenCap;
    if (v !== null && !isNonNegInt(v)) {
      return bad(
        'Batas token harian harus bilangan bulat 0 atau lebih, atau kosong untuk tanpa batas.',
      );
    }
    patch.globalDailyTokenCap = v as number | null;
  }
  if ('assistantDailyMessages' in body) {
    const v = body.assistantDailyMessages;
    if (!isRecord(v)) return bad('Batas pesan asisten harus berupa daftar peran.');
    const out: Record<string, number> = {};
    for (const [k, n] of Object.entries(v)) {
      if (!POLICY_ROLES.includes(k)) return bad(`Peran "${k}" tidak dikenal.`);
      if (!isNonNegInt(n))
        return bad(`Batas pesan harian peran "${k}" harus bilangan bulat 0 atau lebih.`);
      out[k] = n;
    }
    patch.assistantDailyMessages = out;
  }
  if ('assistantRetentionDays' in body) {
    const v = body.assistantRetentionDays;
    if (!isNonNegInt(v) || v < RETENTION_MIN_DAYS || v > RETENTION_MAX_DAYS) {
      return bad(
        `Lama simpan percakapan harus ${RETENTION_MIN_DAYS} sampai ${RETENTION_MAX_DAYS} hari.`,
      );
    }
    patch.assistantRetentionDays = v;
  }
  if ('assistantTone' in body) {
    const v = body.assistantTone;
    if (v !== null && (typeof v !== 'string' || v.length > TONE_MAX_CHARS)) {
      return bad(`Nada asisten maksimal ${TONE_MAX_CHARS} karakter.`);
    }
    patch.assistantTone = typeof v === 'string' && v.trim() === '' ? null : (v as string | null);
  }
  return { ok: true, patch };
}
