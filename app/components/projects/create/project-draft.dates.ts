/**
 * Checks of the phase dates the user edits on the draft review screen (QC-06): a phase ends on or
 * after it starts, starts no earlier than the phase before it, and stays inside the project's
 * start–due range. The server only refuses an end before a start, so the stricter order and range
 * rules live here, before anything is saved. Pure; ISO dates compare correctly as strings.
 */
import { formatCalendarDate } from '~/components/ui/DateText';
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import type { EditablePhase } from './project-draft.flow';

export type PhaseDateErrors = { startDate?: string; endDate?: string };
export type ProjectRange = { startDate: string | null; dueDate: string | null };

/** The problems of one phase, given the latest start among the phases before it. */
function problemsOf(
  p: Pick<EditablePhase, 'startDate' | 'endDate'>,
  previousStart: string | null,
  range: ProjectRange,
  locale: Locale,
): PhaseDateErrors {
  const COPY = NAMESPACES.projectCreate[locale].story;
  const fmt = (d: string) => formatCalendarDate(d, locale);
  const e: PhaseDateErrors = {};
  const { startDate: start, endDate: end } = p;
  if (start && end && end < start) e.endDate = COPY.phaseEndBeforeStart;
  if (start && range.startDate && start < range.startDate) {
    e.startDate = COPY.phaseBeforeProject(fmt(range.startDate));
  } else if (start && range.dueDate && start > range.dueDate) {
    e.startDate = COPY.phaseAfterDue(fmt(range.dueDate));
  } else if (start && previousStart && start < previousStart) {
    e.startDate = COPY.phaseOutOfOrder;
  }
  if (!e.endDate && end && range.dueDate && end > range.dueDate) {
    e.endDate = COPY.phaseAfterDue(fmt(range.dueDate));
  } else if (!e.endDate && end && range.startDate && end < range.startDate) {
    e.endDate = COPY.phaseBeforeProject(fmt(range.startDate));
  }
  return e;
}

/** Problems per phase key, in display order; a phase without problems is absent. */
export function phaseDateProblems(
  phases: readonly EditablePhase[],
  range: ProjectRange,
  locale: Locale = DEFAULT_LOCALE,
): Map<string, PhaseDateErrors> {
  const out = new Map<string, PhaseDateErrors>();
  let previousStart: string | null = null;
  for (const p of phases) {
    const e = problemsOf(p, previousStart, range, locale);
    if (e.startDate || e.endDate) out.set(p.key, e);
    if (p.startDate && (!previousStart || p.startDate > previousStart)) previousStart = p.startDate;
  }
  return out;
}
