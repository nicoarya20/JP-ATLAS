/**
 * The due date "Pakai template" suggests (QC-07): the last day the template's plan reaches, counted
 * from the chosen start date. Pure date arithmetic on `YYYY-MM-DD` strings — no "today" involved.
 */
import { addDays } from '@server/ai/task-draft.dates';
import type { TemplateDetail } from '~/lib/project-templates-api';

/** The largest day offset of any phase start/end or task due in the template; null when none is set. */
export function templateSpanDays(
  detail: Pick<TemplateDetail, 'phases' | 'looseTasks'> | undefined,
): number | null {
  if (!detail) return null;
  const offsets = [
    ...detail.phases.flatMap((p) => [
      p.startOffsetDays,
      p.endOffsetDays,
      ...p.tasks.map((t) => t.dueOffsetDays),
    ]),
    ...detail.looseTasks.map((t) => t.dueOffsetDays),
  ].filter((n): n is number => n !== null);
  return offsets.length > 0 ? Math.max(...offsets) : null;
}

/** `start` plus the template's span, or null when either is missing. */
export function suggestedDue(start: string | null, span: number | null): string | null {
  return start && span !== null ? addDays(start, span) : null;
}

/** True when both dates are set and the due date comes before the start (ISO strings compare as text). */
export const dueBeforeStart = (start: string | null, due: string | null) =>
  Boolean(start && due && due < start);
