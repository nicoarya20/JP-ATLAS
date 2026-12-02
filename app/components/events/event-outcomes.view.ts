/**
 * Pure reading of the review screen (05-events ⑥ ⑦): which outcomes are tasks to create, which
 * were thrown away, what the read-only summary holds, the big button's words, and why "Lanjut"
 * waits. Kept apart from the components so the rules are testable without a DOM.
 */
import { DENY_UI } from '@server/access/decision';
import { meetingAiMessages } from '@server/ai/meeting.limits';
import type { EventOutcomeKind } from '@server/pm/enums';
import { PM_ERRORS, type PmCode } from '@server/pm/errors';
import { DEFAULT_LOCALE, errorText, type Locale, NAMESPACES } from '~/i18n';
import type { OutcomesView, OutcomeView } from '~/lib/events-outcomes-api';

/** The kinds of the read-only "Ringkasan rapat", in display order. */
const copy = (locale: Locale) => NAMESPACES.eventOutcomes[locale].outcomes;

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
export const confirmLabel = (taskCount: number, locale: Locale = DEFAULT_LOCALE): string =>
  taskCount > 0 ? copy(locale).createTasks(taskCount) : copy(locale).saveSummary;

/** The sentence a deny or API code stands for, or null when it has none. */
export function codeMessage(
  code: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  if (!code) return null;
  if (code in DENY_UI)
    return errorText(locale, code, DENY_UI[code as keyof typeof DENY_UI].message);
  if (code in PM_ERRORS) return errorText(locale, code, PM_ERRORS[code as PmCode].message);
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
  locale?: Locale;
};

const blocked = (reason: string, extra: Partial<{ noProject: boolean; aiOff: boolean }> = {}) =>
  ({ kind: 'blocked', reason, noProject: false, aiOff: false, ...extra }) as const;

/**
 * Sorted minutes that did not change are only reopened; anything else is (re)sorted when the
 * viewer may, the AI is on and there is text. Otherwise "Lanjut" is greyed out with its reason.
 */
export function nextStep({
  outcomes,
  aiEnabled,
  dirty,
  empty,
  editable,
  locale = DEFAULT_LOCALE,
}: NextInput): NextStep {
  const C = copy(locale);
  if (!outcomes) return blocked(C.extractFailed);
  const { note, can } = outcomes;
  const sorted = note.status === 'waiting_confirm' && !dirty;
  if (sorted && (!note.stale || !can.extract || !aiEnabled)) return { kind: 'go' };
  if (!can.extract) {
    const code = can.reasons.extract ?? null;
    const reason = codeMessage(code, locale) ?? C.readOnly;
    return blocked(reason, { noProject: code === 'EVENT_NO_PROJECT' });
  }
  if (!editable && dirty) return blocked(C.readOnly);
  if (!aiEnabled) return blocked(C.aiOff, { aiOff: true });
  if (empty) return blocked(meetingAiMessages(locale).textEmpty);
  return { kind: 'extract' };
}

/** A count that reads "N tugas" next to the confirmed badge. */
export const taskCountLabel = (n: number, locale: Locale = DEFAULT_LOCALE) =>
  copy(locale).taskCount(n);

/** Meeting-AI error codes and the `eventOutcomes.ai` key each one reads. */
const AI_CODE_KEYS = {
  AI_DISABLED: 'disabled',
  AI_UNAVAILABLE: 'unavailable',
  PHOTO_UNREADABLE: 'unreadable',
  TEXT_EMPTY: 'textEmpty',
} as const;

/** English sentence of a meeting-AI refusal; null for Indonesian (the server already wrote it) or an unknown code. */
export function aiCodeText(
  code: string | undefined,
  locale: Locale,
  retryAfterSeconds?: number,
): string | null {
  if (locale === 'id' || !code) return null;
  const t = NAMESPACES.eventOutcomes[locale].ai;
  if (code === 'RATE_LIMITED') return t.rateLimited(retryAfterSeconds ?? 1);
  if (code === 'TEXT_TOO_LONG') return meetingAiMessages(locale).textTooLong;
  return code in AI_CODE_KEYS ? t[AI_CODE_KEYS[code as keyof typeof AI_CODE_KEYS]] : null;
}
