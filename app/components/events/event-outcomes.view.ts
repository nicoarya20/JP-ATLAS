/**
 * Pure reading of the review screen (05-events ⑥ ⑦): which outcomes are tasks to create, which
 * were thrown away, what the read-only summary holds, the big button's words, and why "Lanjut"
 * waits. Kept apart from the components so the rules are testable without a DOM.
 */
import { DENY_UI } from '@server/access/decision';
import { MEETING_AI_MESSAGES } from '@server/ai/meeting.limits';
import type { EventOutcomeKind } from '@server/pm/enums';
import { PM_ERRORS, type PmCode } from '@server/pm/errors';
import type { OutcomesView, OutcomeView } from '~/lib/events-outcomes-api';
import { OUTCOMES_COPY as C } from './event-outcomes.copy';

/** The kinds of the read-only "Ringkasan rapat", in display order. */
export const SUMMARY_KINDS = ['decision', 'info', 'question'] as const satisfies readonly Exclude<
  EventOutcomeKind,
  'task'
>[];
export type SummaryKind = (typeof SUMMARY_KINDS)[number];

export type OutcomeGroups = {
  /** Open task drafts: the cards, and the N of "Buat N tugas". */
  tasks: OutcomeView[];
  /** Thrown-away tasks, offered back through "Kembalikan". */
  discarded: OutcomeView[];
  summary: Record<SummaryKind, OutcomeView[]>;
};

/** Splits the list the way screen ⑥ shows it; the server already sorts by position. */
export function groupOutcomes(items: readonly OutcomeView[]): OutcomeGroups {
  const groups: OutcomeGroups = {
    tasks: [],
    discarded: [],
    summary: { decision: [], info: [], question: [] },
  };
  for (const item of items) {
    if (item.kind === 'task') {
      if (item.status === 'discarded') groups.discarded.push(item);
      else if (item.status === 'draft') groups.tasks.push(item);
    } else if (item.status !== 'discarded') {
      groups.summary[item.kind].push(item);
    }
  }
  return groups;
}

/** "Buat N tugas", or "Simpan ringkasan rapat" when no task is left. */
export const confirmLabel = (taskCount: number): string =>
  taskCount > 0 ? C.createTasks(taskCount) : C.saveSummary;

/** The sentence a deny or API code stands for, or null when it has none. */
export function codeMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  if (code in DENY_UI) return DENY_UI[code as keyof typeof DENY_UI].message;
  if (code in PM_ERRORS) return PM_ERRORS[code as PmCode].message;
  return null;
}

/** What "Lanjut" does now: sort with AI, only move on, or wait for the stated reason. */
export type NextStep =
  | { kind: 'extract' }
  | { kind: 'go' }
  | { kind: 'blocked'; reason: string; noProject: boolean; aiOff: boolean };

type NextInput = {
  outcomes: Pick<OutcomesView, 'note' | 'can'> | null;
  aiEnabled: boolean;
  /** The box holds unsaved typing. */
  dirty: boolean;
  /** The box is empty (only whitespace). */
  empty: boolean;
  /** The viewer may type (`canEditNote`). */
  editable: boolean;
};

const blocked = (reason: string, extra: Partial<{ noProject: boolean; aiOff: boolean }> = {}) =>
  ({ kind: 'blocked', reason, noProject: false, aiOff: false, ...extra }) as const;

/**
 * Sorted minutes that did not change are only reopened; anything else is (re)sorted when the
 * viewer may, the AI is on and there is text. Otherwise "Lanjut" is greyed out with its reason.
 */
export function nextStep({ outcomes, aiEnabled, dirty, empty, editable }: NextInput): NextStep {
  if (!outcomes) return blocked(C.extractFailed);
  const { note, can } = outcomes;
  const sorted = note.status === 'waiting_confirm' && !dirty;
  if (sorted && (!note.stale || !can.extract || !aiEnabled)) return { kind: 'go' };
  if (!can.extract) {
    const code = can.reasons.extract ?? null;
    const reason = codeMessage(code) ?? C.readOnly;
    return blocked(reason, { noProject: code === 'EVENT_NO_PROJECT' });
  }
  if (!editable && dirty) return blocked(C.readOnly);
  if (!aiEnabled) return blocked(C.aiOff, { aiOff: true });
  if (empty) return blocked(MEETING_AI_MESSAGES.textEmpty);
  return { kind: 'extract' };
}

/** A count that reads "N tugas" next to the confirmed badge. */
export const taskCountLabel = (n: number) => `(${n} tugas)`;
