/** Pure helpers for /dev/ai-usage: number and money formatting, chart scaling, policy form <-> payload. */
import type { AiPolicyPatch, AiPolicyView, DailyPoint } from './ai-usage-api';

export const RETENTION_MIN_DAYS = 1;
export const RETENTION_MAX_DAYS = 365;
export const TONE_MAX_CHARS = 500;
const COST_DIGITS = 4;
const MILLION = 1_000_000;

/** Token count with thousands separators; compact above one million ("1,2 jt"). */
export function formatTokens(n: number): string {
  if (n >= MILLION) {
    return `${(n / MILLION).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  }
  return n.toLocaleString('id-ID');
}

/** Audio seconds as minutes, one decimal, id-ID ("1,5"). */
export function formatAudioMinutes(seconds: number): string {
  return (seconds / 60).toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** USD amount with `$`; null means no price is known and renders an em dash. */
export function formatUsd(n: number | null): string {
  if (n === null) return '—';
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: COST_DIGITS };
  return `$${n.toLocaleString('en-US', digits)}`;
}

/** Bar heights as 0..1 fractions of the series maximum; an all-zero series gives all zeros. */
export function barFractions(points: DailyPoint[], pick: (p: DailyPoint) => number): number[] {
  const max = Math.max(0, ...points.map(pick));
  return points.map((p) => (max === 0 ? 0 : pick(p) / max));
}

/** Short "d/m" label for a `YYYY-MM-DD` date, without time-zone shifting. */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/** Form state of the "Batas" card: every field a string so empty can mean "no limit". */
export type PolicyFormState = {
  featureDailyCalls: Record<string, string>;
  globalDailyTokenCap: string;
  assistantDailyMessages: Record<string, string>;
  assistantRetentionDays: string;
  assistantTone: string;
};

const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

/** Policy from the server to form state. */
export function policyToForm(
  p: AiPolicyView,
  features: string[],
  roles: string[],
): PolicyFormState {
  return {
    featureDailyCalls: Object.fromEntries(features.map((f) => [f, str(p.featureDailyCalls[f])])),
    globalDailyTokenCap: str(p.globalDailyTokenCap),
    assistantDailyMessages: Object.fromEntries(
      roles.map((r) => [r, str(p.assistantDailyMessages[r])]),
    ),
    assistantRetentionDays: str(p.assistantRetentionDays),
    assistantTone: p.assistantTone ?? '',
  };
}

const toIntOrNull = (s: string): number | null => (s.trim() === '' ? null : Number(s));

/** Form state to the PUT body: empty limit fields become null (off), empty tone becomes null. */
export function formToPolicyPatch(f: PolicyFormState): AiPolicyPatch {
  const messages: Record<string, number> = {};
  for (const [role, v] of Object.entries(f.assistantDailyMessages)) {
    const n = toIntOrNull(v);
    if (n !== null) messages[role] = n;
  }
  return {
    featureDailyCalls: Object.fromEntries(
      Object.entries(f.featureDailyCalls).map(([k, v]) => [k, toIntOrNull(v)]),
    ),
    globalDailyTokenCap: toIntOrNull(f.globalDailyTokenCap),
    assistantDailyMessages: messages,
    assistantRetentionDays: Number(f.assistantRetentionDays),
    assistantTone: f.assistantTone.trim() === '' ? null : f.assistantTone,
  };
}

/** Indonesian message for the first invalid field, or null when the form can be sent. */
export function validatePolicyForm(f: PolicyFormState): string | null {
  const limits = [
    ...Object.values(f.featureDailyCalls),
    f.globalDailyTokenCap,
    ...Object.values(f.assistantDailyMessages),
  ];
  if (limits.some((s) => s.trim() !== '' && !/^\d+$/.test(s.trim()))) {
    return 'Batas harus bilangan bulat 0 atau lebih, atau dikosongkan.';
  }
  const days = Number(f.assistantRetentionDays);
  if (!Number.isInteger(days) || days < RETENTION_MIN_DAYS || days > RETENTION_MAX_DAYS) {
    return `Retensi percakapan harus ${RETENTION_MIN_DAYS} sampai ${RETENTION_MAX_DAYS} hari.`;
  }
  if (f.assistantTone.length > TONE_MAX_CHARS) {
    return `Gaya bahasa maksimal ${TONE_MAX_CHARS} karakter.`;
  }
  return null;
}
