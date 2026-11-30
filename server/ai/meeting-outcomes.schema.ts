/**
 * Strict reading of the outcomes the model returned. The answer is untrusted: only known keys are
 * copied, a ref that is not in the offered list becomes no assignee (the heard name is kept), a quote
 * that is not in the minutes is dropped, dates are resolved by code from the meeting date, and an
 * answer of the wrong shape or with too many items is rejected as a whole (05-events #9: leave it
 * empty, never guess).
 */
import { EVENT_OUTCOME_KINDS, type EventOutcomeKind } from '../pm/enums';
import {
  MEETING_ASSIGNEE_HEARD_MAX,
  MEETING_EVIDENCE_MAX,
  MEETING_OUTCOME_TASK_TEXT_MAX,
  MEETING_OUTCOME_TEXT_MAX,
  MEETING_OUTCOMES_MAX,
} from './meeting.limits';
import { refOf } from './meeting-outcomes.prompt';
import { resolveDue } from './task-draft.dates';
import { cleanText, parseDue } from './task-draft.schema';

/** One proposal for a person to confirm, edit or discard; empty fields are left for a human. */
export type OutcomeDraft = {
  kind: EventOutcomeKind;
  text: string;
  evidenceQuote: string | null;
  assigneeId: string | null;
  assigneeHeard: string | null;
  dueDate: string | null;
  /** Set when the resolved due date is already before today: kept, but the reviewer is warned. */
  dueWarning?: 'past';
};

export type OutcomesContext = {
  noteText: string;
  /** `YYYY-MM-DD` in the team zone; relative dates count from here (user decision). */
  meetingDate: string;
  /** `YYYY-MM-DD` from the server, only for the past-due warning. */
  today: string;
  /** People in ref order (`p1` first); only their ids are read here. */
  people: readonly { id: string }[];
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lower case with whitespace runs as one space; the look-alike `‹` from the prompt counts as `<`. */
export function normalizeForQuote(s: string): string {
  return s.replace(/‹/g, '<').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The quote when it really is in the minutes (whitespace and case aside), else null. */
function quoteIn(v: unknown, normalizedNote: string): string | null {
  const quote = cleanText(v, Number.MAX_SAFE_INTEGER);
  if (!quote) return null;
  const needle = normalizeForQuote(quote);
  return needle && normalizedNote.includes(needle) ? quote.slice(0, MEETING_EVIDENCE_MAX) : null;
}

function parseItem(
  v: unknown,
  ctx: OutcomesContext,
  normalizedNote: string,
  refs: Map<string, string>,
): OutcomeDraft | null {
  if (!isObj(v)) return null;
  const kind = EVENT_OUTCOME_KINDS.find((k) => k === v.kind);
  if (!kind) return null;
  const max = kind === 'task' ? MEETING_OUTCOME_TASK_TEXT_MAX : MEETING_OUTCOME_TEXT_MAX;
  // An outcome is one line on the review screen: line breaks and runs of spaces collapse first.
  const text = cleanText(typeof v.text === 'string' ? v.text.replace(/\s+/g, ' ') : v.text, max);
  if (!text) return null;
  const ref = typeof v.assignee_ref === 'string' ? v.assignee_ref.trim() : '';
  const token = parseDue(v.due);
  const dueDate = token ? resolveDue(token, ctx.meetingDate) : null;
  const item: OutcomeDraft = {
    kind,
    text,
    evidenceQuote: quoteIn(v.evidence_quote, normalizedNote),
    assigneeId: refs.get(ref) ?? null,
    assigneeHeard: cleanText(v.assignee_heard, MEETING_ASSIGNEE_HEARD_MAX),
    dueDate,
  };
  if (dueDate && dueDate < ctx.today) item.dueWarning = 'past';
  return item;
}

/**
 * The validated outcomes (items without text are dropped), or null when the answer must not be used
 * (wrong shape, or more than `MEETING_OUTCOMES_MAX` items: treated as broken, not cut).
 */
export function parseOutcomesOutput(raw: unknown, ctx: OutcomesContext): OutcomeDraft[] | null {
  if (!isObj(raw) || !Array.isArray(raw.items) || raw.items.length > MEETING_OUTCOMES_MAX) {
    return null;
  }
  const refs = new Map(ctx.people.map((p, i) => [refOf(i), p.id]));
  const normalizedNote = normalizeForQuote(ctx.noteText);
  const items: OutcomeDraft[] = [];
  for (const v of raw.items) {
    const item = parseItem(v, ctx, normalizedNote, refs);
    if (item) items.push(item);
  }
  return items;
}
