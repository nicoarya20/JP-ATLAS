/** Pure helpers of the Teamify project card: initials, stable mark colour, bar colour, padded counts. */
import { describe, expect, it } from 'bun:test';
import {
  MARK_COLORS,
  markColor,
  padCount,
  progressColor,
  projectInitials,
} from '../../app/components/projects/project-tile';

describe('projectInitials', () => {
  it('takes the first two letters, first one capitalised', () => {
    expect(projectInitials('pixels design studio')).toBe('Pi');
    expect(projectInitials('  #12 Audit')).toBe('12');
    expect(projectInitials('Ä')).toBe('Ä');
    expect(projectInitials('—')).toBe('?');
  });
});

describe('markColor', () => {
  it('is stable for an id and always a palette name', () => {
    expect(markColor('p-1')).toBe(markColor('p-1'));
    const seen = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => markColor(id)));
    for (const c of seen) expect(MARK_COLORS).toContain(c);
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('progressColor', () => {
  it('follows the condition, and done projects are green', () => {
    expect(
      progressColor({ status: 'active', condition: { level: 'off_track', reason: null } }),
    ).toBe('danger');
    expect(progressColor({ status: 'active', condition: { level: 'at_risk', reason: null } })).toBe(
      'warn',
    );
    expect(
      progressColor({ status: 'active', condition: { level: 'on_track', reason: null } }),
    ).toBe('ok');
    expect(progressColor({ status: 'completed', condition: null })).toBe('ok');
    expect(progressColor({ status: 'draft', condition: null })).toBe('atlas');
  });
});

describe('padCount', () => {
  it('pads to two digits like "02 / 56" and never goes negative', () => {
    expect(padCount(2)).toBe('02');
    expect(padCount(56)).toBe('56');
    expect(padCount(120)).toBe('120');
    expect(padCount(-3)).toBe('00');
  });
});
