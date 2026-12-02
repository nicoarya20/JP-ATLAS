/**
 * Fixed limits and messages of "Tulis saja ✦" (A1). Pure: no env reads, so the future UI
 * can import the text limit and the messages. Provider settings (key, model, timeout) are read
 * from the environment at call time in `ai.config.ts`.
 */
import { tServer } from '../i18n/translate';
import { DEFAULT_LOCALE, type Locale } from '../locale';

/** Longest story the endpoint accepts, counted after trimming. */
export const TASK_DRAFT_TEXT_MAX = 2000;

/** Most drafts one story may yield; a model answer with more is treated as broken, not cut. */
export const TASK_DRAFTS_MAX = 10;

/** Longest question, assignee note and display name that leave the server. */
export const TASK_DRAFT_QUESTION_MAX = 200;
export const TASK_DRAFT_NOTE_MAX = 200;
export const TASK_DRAFT_NAME_MAX = 80;

/** Most project members offered to the model and to the name matcher. */
export const TASK_DRAFT_MEMBERS_MAX = 200;

/** Per-user cap on provider calls: a call costs money, so this is lower than the write limiter. */
export const TASK_DRAFT_RATE_MAX = 10;
export const TASK_DRAFT_RATE_WINDOW_MS = 60_000;

/** A relative due date further than this many days ahead is not a plausible due date (null). */
export const TASK_DRAFT_OFFSET_MAX_DAYS = 730;
/** Same horizon in calendar months, for "3 bulan lagi" (`{ kind: 'months' }`). */
export const TASK_DRAFT_OFFSET_MAX_MONTHS = 24;
/** An explicit date more than this many days from today (either way) is dropped (null). */
export const TASK_DRAFT_DATE_WINDOW_DAYS = 3650;

/** Error codes of the endpoint, besides the shared PM codes (`NOT_FOUND`, `NOT_MEMBER`, ...). */
export const TASK_DRAFT_CODES = {
  disabled: 'AI_DISABLED',
  unavailable: 'AI_UNAVAILABLE',
  textEmpty: 'TEXT_EMPTY',
  textTooLong: 'TEXT_TOO_LONG',
} as const;

/** Messages the form shows as is; the fallback sentence tells the user what to do next. Words live in the `taskForm` dictionary. */
export function draftMessages(locale: Locale = DEFAULT_LOCALE) {
  const m = tServer(locale, 'taskForm').draftMessages;
  return {
    disabled: m.disabled,
    unavailable: m.unavailable,
    textEmpty: m.textEmpty,
    textTooLong: m.textTooLong(TASK_DRAFT_TEXT_MAX),
    notWorker: m.notWorker,
    ambiguousName: m.ambiguousName,
    whichOne: m.whichOne,
    selfNotWorker: m.selfNotWorker,
    rateLimited: m.rateLimited,
  };
}

/** The same messages in Indonesian, for callers without a request. */
export const TASK_DRAFT_MESSAGES = draftMessages('id');
