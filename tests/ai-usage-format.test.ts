import { describe, expect, it } from 'bun:test';
import type { AiPolicyView, DailyPoint } from '../app/lib/ai-usage-api';
import {
  barFractions,
  formatTokens,
  formatUsd,
  formToPolicyPatch,
  policyToForm,
  shortDate,
  validatePolicyForm,
} from '../app/lib/ai-usage-format';

const policy: AiPolicyView = {
  featureDailyCalls: { 'task-ai': 50, chat: null },
  globalDailyTokenCap: null,
  assistantDailyMessages: { member: 30 },
  assistantRetentionDays: 30,
  assistantTone: null,
  updatedAt: null,
};
const features = ['task-ai', 'chat', 'summary'];
const roles = ['member', 'admin'];

describe('ai-usage-format', () => {
  it('formats money and tokens', () => {
    expect(formatUsd(null)).toBe('—');
    expect(formatUsd(1.5)).toBe('$1.50');
    expect(formatUsd(0.12345)).toBe('$0.1235');
    expect(formatTokens(1_500_000)).toContain('jt');
    expect(formatTokens(999)).toBe('999');
  });

  it('scales bars against the maximum and survives an all-zero series', () => {
    const pts = [1, 4, 2].map((calls, i) => ({
      date: `2026-11-0${i + 1}`,
      calls,
      tokens: 0,
      costUsd: 0,
      errors: 0,
    })) as DailyPoint[];
    expect(barFractions(pts, (p) => p.calls)).toEqual([0.25, 1, 0.5]);
    expect(barFractions(pts, (p) => p.tokens)).toEqual([0, 0, 0]);
    expect(shortDate('2026-11-05')).toBe('5/11');
  });

  it('turns empty fields into null limits and omits roles without a limit', () => {
    const form = policyToForm(policy, features, roles);
    expect(form.featureDailyCalls).toEqual({ 'task-ai': '50', chat: '', summary: '' });
    const patch = formToPolicyPatch(form);
    expect(patch.featureDailyCalls).toEqual({ 'task-ai': 50, chat: null, summary: null });
    expect(patch.assistantDailyMessages).toEqual({ member: 30 });
    expect(patch.globalDailyTokenCap).toBeNull();
    expect(patch.assistantTone).toBeNull();
    expect(patch.assistantRetentionDays).toBe(30);
  });

  it('validates limits, retention range and tone length', () => {
    const ok = policyToForm(policy, features, roles);
    expect(validatePolicyForm(ok)).toBeNull();
    expect(validatePolicyForm({ ...ok, globalDailyTokenCap: '-5' })).toContain('bilangan bulat');
    expect(validatePolicyForm({ ...ok, assistantRetentionDays: '0' })).toContain('Retensi');
    expect(validatePolicyForm({ ...ok, assistantRetentionDays: '366' })).toContain('Retensi');
    expect(validatePolicyForm({ ...ok, assistantTone: 'x'.repeat(501) })).toContain('500');
  });
});
