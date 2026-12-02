/**
 * Pure geometry of the task timeline (Gantt): the drawn range, its scale and columns, the "today"
 * line and where each task sits, all as percentages of the range so the view scales with its box.
 * Dates are `YYYY-MM-DD`; "today" is passed in (the server's), never read from the browser clock.
 */
import type { IsoDate } from '@server/metrics/dates';
import { dayNum, fromDayNum, isIso } from '~/components/projects/gantt-dates';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import {
  rangeFor,
  scaleFor,
  TASK_GANTT,
  type TaskGanttScale,
  type TimeTick,
  ticksFor,
  timelineRemFor,
} from './task-gantt-scale';

export type GanttTaskSource = { id: string; startDate: string | null; dueDate: string | null };

/** Start and due date: a bar, normalised so `startDate <= dueDate`. */
export type TaskBarRow = {
  id: string;
  kind: 'bar';
  startDate: IsoDate;
  dueDate: IsoDate;
  leftPct: number;
  widthPct: number;
};
/** Only a due date: a diamond on that day. */
export type TaskDueRow = { id: string; kind: 'due'; dueDate: IsoDate; leftPct: number };
/** Only a start date: a short open-ended stub from that day. */
export type TaskStartRow = {
  id: string;
  kind: 'start';
  startDate: IsoDate;
  leftPct: number;
  widthPct: number;
};
export type TaskGanttRow = TaskBarRow | TaskDueRow | TaskStartRow;

export type TaskGanttLayout = {
  /** Whole weeks or months around the dated tasks; null when no task has a date. */
  range: { start: IsoDate; end: IsoDate; totalDays: number } | null;
  scale: TaskGanttScale;
  timelineRem: number;
  ticks: TimeTick[];
  /** Centre of today's column, or null when today is outside the range (or unknown). */
  todayPct: number | null;
  /** Dated tasks, in input order. */
  rows: TaskGanttRow[];
  /** Ids of tasks without any date: listed under "Tanpa tanggal". */
  unscheduled: string[];
};

const PCT = 100;

const isoOrNull = (v: string | null): IsoDate | null => (isIso(v) ? v : null);

/** The days a task occupies on the timeline, or null when it has no valid date. */
function daysOf(s: GanttTaskSource): { lo: number; hi: number } | null {
  const start = isoOrNull(s.startDate);
  const due = isoOrNull(s.dueDate);
  if (start && due) {
    const a = dayNum(start);
    const b = dayNum(due);
    return { lo: Math.min(a, b), hi: Math.max(a, b) };
  }
  if (due) return { lo: dayNum(due), hi: dayNum(due) };
  if (start) return { lo: dayNum(start), hi: dayNum(start) + TASK_GANTT.START_ONLY_DAYS - 1 };
  return null;
}

/** Lays the tasks out on one shared timeline; `today` is the server's `YYYY-MM-DD` (or null). */
export function layoutTaskGantt(
  sources: readonly GanttTaskSource[],
  today: string | null,
  locale: Locale = DEFAULT_LOCALE,
): TaskGanttLayout {
  const spans = sources.map((s) => ({ s, days: daysOf(s) }));
  const unscheduled = spans.filter((x) => !x.days).map((x) => x.s.id);
  const dated = spans.flatMap((x) => (x.days ? [{ s: x.s, ...x.days }] : []));
  if (dated.length === 0) {
    return {
      range: null,
      scale: 'week',
      timelineRem: TASK_GANTT.MIN_TIMELINE_REM,
      ticks: [],
      todayPct: null,
      rows: [],
      unscheduled,
    };
  }
  const lo = Math.min(...dated.map((d) => d.lo));
  const hi = Math.max(...dated.map((d) => d.hi));
  const scale = scaleFor(hi - lo + 1);
  const { first, last } = rangeFor(scale, lo, hi);
  const total = last - first + 1;

  const at = (n: number) => ((n - first) / total) * PCT;
  // The centre of the day, so a marker sits in the middle of its column.
  const mark = (n: number) => ((n - first + 0.5) / total) * PCT;
  const bar = (from: number, to: number) => {
    const widthPct = Math.min(
      PCT,
      Math.max(TASK_GANTT.MIN_BAR_PCT, ((to - from + 1) / total) * PCT),
    );
    return { widthPct, leftPct: Math.min(at(from), PCT - widthPct) };
  };

  const rows = dated.map(({ s, lo: a, hi: b }): TaskGanttRow => {
    const start = isoOrNull(s.startDate);
    const due = isoOrNull(s.dueDate);
    if (start && due) {
      return {
        id: s.id,
        kind: 'bar',
        startDate: fromDayNum(a),
        dueDate: fromDayNum(b),
        ...bar(a, b),
      };
    }
    if (due) return { id: s.id, kind: 'due', dueDate: due, leftPct: mark(a) };
    return { id: s.id, kind: 'start', startDate: start as IsoDate, ...bar(a, b) };
  });

  const t = isIso(today) ? dayNum(today) : null;
  return {
    range: { start: fromDayNum(first), end: fromDayNum(last), totalDays: total },
    scale,
    timelineRem: timelineRemFor(scale, total),
    ticks: ticksFor(scale, first, last, locale),
    todayPct: t !== null && t >= first && t <= last ? mark(t) : null,
    rows,
    unscheduled,
  };
}
