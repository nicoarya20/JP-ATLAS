/** Automatic phase status (H-B10): the rule, the manual override and the activity word of a move. */
import { describe, expect, it } from 'bun:test';
import {
  derivePhaseStatus,
  effectivePhaseStatus,
  NO_PHASE_TASKS,
  statusActivityAction,
} from '../../server/project/project-plan.derive';

const T1 = new Date('2026-10-05T02:00:00Z'); // test-only
const T2 = new Date('2026-10-09T02:00:00Z'); // test-only
const stats = (over: Partial<typeof NO_PHASE_TASKS>) => ({ ...NO_PHASE_TASKS, ...over });

describe('derivePhaseStatus', () => {
  it('is "not started" for an empty phase and for one whose tasks are all still to do', () => {
    expect(derivePhaseStatus(NO_PHASE_TASKS)).toBe('not_started');
    expect(derivePhaseStatus(stats({ taskCount: 3 }))).toBe('not_started');
  });

  it('is "in progress" as soon as one task is worked on or done', () => {
    expect(derivePhaseStatus(stats({ taskCount: 3, startedCount: 1 }))).toBe('in_progress');
    expect(derivePhaseStatus(stats({ taskCount: 3, startedCount: 1, doneCount: 1 }))).toBe(
      'in_progress',
    );
  });

  it('is "done" only when every counted task is done', () => {
    expect(derivePhaseStatus(stats({ taskCount: 2, startedCount: 2, doneCount: 2 }))).toBe('done');
  });
});

describe('effectivePhaseStatus', () => {
  const stored = {
    status: 'not_started' as const,
    statusManual: false,
    startedAt: null,
    finishedAt: null,
  };

  it('follows the tasks, with the stamps taken from them', () => {
    const shown = effectivePhaseStatus(
      stored,
      stats({ taskCount: 2, startedCount: 2, doneCount: 2, firstStartedAt: T1, lastDoneAt: T2 }),
    );
    expect(shown).toEqual({ status: 'done', statusSource: 'auto', startedAt: T1, finishedAt: T2 });
    const running = effectivePhaseStatus(
      stored,
      stats({ taskCount: 2, startedCount: 1, firstStartedAt: T1, lastDoneAt: T2 }),
    );
    expect(running).toMatchObject({ status: 'in_progress', startedAt: T1, finishedAt: null });
  });

  it('shows the stored status and stamps of a phase set by hand, whatever the tasks say', () => {
    const pinned = { status: 'done' as const, statusManual: true, startedAt: T1, finishedAt: T2 };
    expect(effectivePhaseStatus(pinned, NO_PHASE_TASKS)).toEqual({
      status: 'done',
      statusSource: 'manual',
      startedAt: T1,
      finishedAt: T2,
    });
  });
});

describe('statusActivityAction', () => {
  it('uses the words the activity feed already has a sentence for', () => {
    expect(statusActivityAction('not_started', 'in_progress')).toBe('phase.started');
    expect(statusActivityAction('in_progress', 'done')).toBe('phase.finished');
    expect(statusActivityAction('not_started', 'done')).toBe('phase.finished');
    expect(statusActivityAction('done', 'in_progress')).toBe('phase.updated');
    expect(statusActivityAction('in_progress', 'not_started')).toBe('phase.updated');
  });
});
