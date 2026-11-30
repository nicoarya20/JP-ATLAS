/** Task timeline geometry (Tampilan Gantt, V3): scale choice, columns, bar/marker positions, today. */
import { describe, expect, it } from 'bun:test';
import { dayNum } from '../app/components/projects/gantt-dates';
import { layoutTaskGantt } from '../app/components/tasks/gantt/task-gantt-layout';
import {
  scaleFor,
  TASK_GANTT,
  tickGridImage,
  ticksFor,
  timelineRemFor,
  weekStartOf,
} from '../app/components/tasks/gantt/task-gantt-scale';

const src = (id: string, startDate: string | null, dueDate: string | null) => ({
  id,
  startDate,
  dueDate,
});

describe('weekStartOf', () => {
  it('goes back to the Monday of the week, and keeps a Monday as is', () => {
    expect(weekStartOf(dayNum('2026-11-30'))).toBe(dayNum('2026-11-30')); // Monday
    expect(weekStartOf(dayNum('2026-12-02'))).toBe(dayNum('2026-11-30')); // Wednesday
    expect(weekStartOf(dayNum('2026-12-06'))).toBe(dayNum('2026-11-30')); // Sunday
  });
});

describe('scaleFor', () => {
  it('uses weeks up to 12 weeks of dated days and months beyond', () => {
    expect(scaleFor(1)).toBe('week');
    expect(scaleFor(TASK_GANTT.WEEK_SCALE_MAX_DAYS)).toBe('week');
    expect(scaleFor(TASK_GANTT.WEEK_SCALE_MAX_DAYS + 1)).toBe('month');
  });
});

describe('layoutTaskGantt — week scale', () => {
  const layout = layoutTaskGantt(
    [src('bar', '2026-10-05', '2026-10-11'), src('due', null, '2026-10-20')],
    '2026-10-07',
  );

  it('draws whole Monday-first weeks around the dated tasks', () => {
    expect(layout.scale).toBe('week');
    expect(layout.range).toEqual({ start: '2026-10-05', end: '2026-10-25', totalDays: 21 });
    expect(layout.ticks.map((t) => t.label)).toEqual(['5 Okt 2026', '12 Okt', '19 Okt']);
    expect(layout.ticks.map((t) => t.leftPct)).toEqual([0, (7 / 21) * 100, (14 / 21) * 100]);
  });

  it('places a bar from its start day to the end of its due day', () => {
    const bar = layout.rows.find((r) => r.id === 'bar');
    expect(bar).toMatchObject({ kind: 'bar', startDate: '2026-10-05', dueDate: '2026-10-11' });
    if (bar?.kind !== 'bar') throw new Error('expected a bar');
    expect(bar.leftPct).toBe(0);
    expect(bar.widthPct).toBeCloseTo((7 / 21) * 100, 6);
  });

  it('puts a due-only diamond and the today line in the middle of their day', () => {
    const due = layout.rows.find((r) => r.id === 'due');
    expect(due).toMatchObject({ kind: 'due', dueDate: '2026-10-20' });
    expect(due?.leftPct).toBeCloseTo((15.5 / 21) * 100, 6);
    expect(layout.todayPct).toBeCloseTo((2.5 / 21) * 100, 6);
  });

  it('is at least the minimum width, so a short range stays readable', () => {
    expect(layout.timelineRem).toBe(TASK_GANTT.MIN_TIMELINE_REM);
  });
});

describe('layoutTaskGantt — rows', () => {
  it('normalises a start after the due date into a forward bar', () => {
    const [row] = layoutTaskGantt([src('x', '2026-10-09', '2026-10-06')], null).rows;
    expect(row).toMatchObject({ kind: 'bar', startDate: '2026-10-06', dueDate: '2026-10-09' });
  });

  it('gives a start-only task a short open-ended stub of START_ONLY_DAYS', () => {
    const layout = layoutTaskGantt([src('s', '2026-10-07', null)], null);
    const [row] = layout.rows;
    expect(row?.kind).toBe('start');
    if (row?.kind !== 'start') throw new Error('expected a stub');
    const total = layout.range?.totalDays ?? 0;
    expect(row.widthPct).toBeCloseTo((TASK_GANTT.START_ONLY_DAYS / total) * 100, 6);
    expect(row.leftPct).toBeCloseTo((2 / total) * 100, 6); // Wed 7 Oct in the week of Mon 5 Oct
  });

  it('lists undated tasks as unscheduled and keeps input order for the rest', () => {
    const layout = layoutTaskGantt(
      [src('b', null, '2026-10-08'), src('none', null, null), src('a', '2026-10-01', '2026-10-02')],
      null,
    );
    expect(layout.rows.map((r) => r.id)).toEqual(['b', 'a']);
    expect(layout.unscheduled).toEqual(['none']);
  });

  it('has no range, columns or today line when nothing is dated', () => {
    const layout = layoutTaskGantt([src('none', null, null)], '2026-10-07');
    expect(layout).toMatchObject({ range: null, ticks: [], rows: [], todayPct: null });
    expect(layout.unscheduled).toEqual(['none']);
  });

  it('keeps a one-day bar visible in a long range', () => {
    const layout = layoutTaskGantt(
      [src('long', '2026-01-01', '2026-12-31'), src('one', '2026-06-10', '2026-06-10')],
      null,
    );
    const one = layout.rows.find((r) => r.id === 'one');
    if (one?.kind !== 'bar') throw new Error('expected a bar');
    expect(one.widthPct).toBe(TASK_GANTT.MIN_BAR_PCT);
  });
});

describe('layoutTaskGantt — month scale and today', () => {
  const layout = layoutTaskGantt([src('m', '2026-01-10', '2026-06-20')], '2026-09-01');

  it('switches to whole months with Indonesian names past 12 weeks', () => {
    expect(layout.scale).toBe('month');
    expect(layout.range).toEqual({ start: '2026-01-01', end: '2026-06-30', totalDays: 181 });
    expect(layout.ticks.map((t) => t.label)).toEqual([
      'Jan 2026',
      'Feb 2026',
      'Mar 2026',
      'Apr 2026',
      'Mei 2026',
      'Jun 2026',
    ]);
    expect(layout.timelineRem).toBeCloseTo(181 * TASK_GANTT.REM_PER_DAY_MONTH, 6);
  });

  it('draws no today line when today is outside the range or unknown', () => {
    expect(layout.todayPct).toBeNull();
    expect(layoutTaskGantt([src('m', '2026-01-10', '2026-06-20')], null).todayPct).toBeNull();
    expect(layoutTaskGantt([src('m', '2026-01-10', '2026-06-20')], 'kemarin').todayPct).toBeNull();
  });

  it('coarsens a mistyped far year instead of drawing thousands of columns', () => {
    const far = layoutTaskGantt([src('typo', '2026-01-01', '9999-12-31')], null);
    expect(far.ticks.length).toBeLessThanOrEqual(TASK_GANTT.MAX_MONTH_TICKS);
    expect(far.timelineRem).toBe(TASK_GANTT.MAX_TIMELINE_REM);
  });
});

describe('ticks and grid', () => {
  it('names the year again on the first week of a new year', () => {
    const ticks = ticksFor('week', dayNum('2026-12-21'), dayNum('2027-01-10'));
    expect(ticks.map((t) => t.label)).toEqual(['21 Des 2026', '28 Des', '4 Jan 2027']);
  });

  it('bounds the timeline width on both scales', () => {
    expect(timelineRemFor('week', 7)).toBe(TASK_GANTT.MIN_TIMELINE_REM);
    expect(timelineRemFor('week', 84)).toBeCloseTo(84 * TASK_GANTT.REM_PER_DAY_WEEK, 6);
    expect(timelineRemFor('month', 100_000)).toBe(TASK_GANTT.MAX_TIMELINE_REM);
  });

  it('paints one gradient for all columns, or none without columns', () => {
    expect(tickGridImage([], 'red')).toBe('none');
    const image = tickGridImage(
      ticksFor('week', dayNum('2026-10-05'), dayNum('2026-10-18')),
      'red',
    );
    expect(image.startsWith('linear-gradient(to right,')).toBe(true);
    expect(image.match(/red/g)?.length).toBe(4); // two columns, two stops each
  });
});
