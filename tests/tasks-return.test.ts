/**
 * Leaving the task forms (T-05): after Simpan or Batal the form is never left in the history, so
 * "← Kembali" on the task afterwards goes to the list instead of reopening the form.
 */
import { describe, expect, it } from 'bun:test';
import { cameFromTask, FROM_TASK_STATE, leaveStep } from '../app/lib/tasks-return';

const DETAIL = '/app/tasks/42'; // test-only
/** React Router's history state: `idx` counts in-app entries before this one. */
const history = (idx: number) => ({ usr: null, key: 'k', idx });

describe('leaveStep', () => {
  it('goes back to the entry the form was opened from (list → detail → Ubah → Simpan)', () => {
    expect(leaveStep(history(2), DETAIL)).toEqual({ kind: 'back' });
  });

  it('replaces the form, never pushes, when the form was opened directly', () => {
    expect(leaveStep(history(0), DETAIL)).toEqual({ kind: 'replace', to: DETAIL });
    expect(leaveStep(null, DETAIL)).toEqual({ kind: 'replace', to: DETAIL });
  });

  it('replaces the form when the entry before is not the task', () => {
    expect(leaveStep(history(3), DETAIL, false)).toEqual({ kind: 'replace', to: DETAIL });
  });
});

describe('cameFromTask', () => {
  it('reads the state the "Ubah tugas" link sets, and nothing else', () => {
    expect(cameFromTask(FROM_TASK_STATE)).toBe(true);
    expect(cameFromTask(null)).toBe(false);
    expect(cameFromTask({ fromTask: 'yes' })).toBe(false);
  });
});
