import { describe, expect, it } from 'bun:test';
import { PROJECT_STATUSES } from '@server/pm/enums';
import { ganttColor } from '../../app/components/projects/gantt-style';
import { ConditionCell } from '../../app/components/projects/ProjectCard';
import { ProjectTile } from '../../app/components/projects/ProjectTile';
import {
  isReadyToClose,
  presentedCondition,
  READY_COPY,
  READY_LABEL,
} from '../../app/components/projects/ready-to-close';
import { CONDITION_LABELS } from '../../app/lib/pm-labels';
import { item, render, TODAY } from './project-fixtures';

/** Running, every task done, due date past: the condition formula still says Terlambat. */
const ready = item({
  dueDate: '2026-10-01',
  progress: { done: 4, total: 4, percent: 100 },
  condition: { level: 'off_track', reason: 'Tenggat lewat 6 hari' },
});

describe('isReadyToClose (H-I5)', () => {
  it('is true only for a running project with tasks that are all done', () => {
    expect(isReadyToClose(ready)).toBe(true);
    expect(isReadyToClose({ ...ready, progress: { done: 3, total: 4, percent: 75 } })).toBe(false);
    expect(isReadyToClose({ ...ready, progress: { done: 0, total: 0, percent: null } })).toBe(
      false,
    );
    for (const status of PROJECT_STATUSES.filter((s) => s !== 'active')) {
      expect(isReadyToClose({ ...ready, status })).toBe(false);
    }
  });

  it('hides the server condition only for a ready-to-close project', () => {
    expect(presentedCondition(ready)).toBeNull();
    const open = { ...ready, progress: { done: 1, total: 4, percent: 25 } };
    expect(presentedCondition(open)).toEqual(ready.condition);
  });
});

describe('project list views of a ready-to-close project', () => {
  it('list cell shows "Siap ditutup" and the hint instead of Terlambat', async () => {
    const html = await render(<ConditionCell project={ready} />);
    expect(html).toContain(READY_LABEL.label);
    expect(html).toContain(READY_COPY.hint);
    expect(html).not.toContain(CONDITION_LABELS.off_track.label);
    expect(html).not.toContain('Tenggat lewat 6 hari');
  });

  it('list cell keeps the condition while a task is still open', async () => {
    const html = await render(
      <ConditionCell project={{ ...ready, progress: { done: 3, total: 4, percent: 75 } }} />,
    );
    expect(html).toContain(CONDITION_LABELS.off_track.label);
    expect(html).not.toContain(READY_COPY.hint);
  });

  it('grid tile shows the badge and hint, and no red due chip', async () => {
    const html = await render(<ProjectTile project={ready} today={TODAY} />);
    expect(html).toContain(READY_LABEL.label);
    expect(html).toContain(READY_COPY.hint);
    expect(html).not.toContain(CONDITION_LABELS.off_track.label);
    expect(html).not.toContain('danger');
  });

  it('gantt bar falls back to the status colour, not the late red', () => {
    expect(ganttColor(ready)).not.toBe('danger');
    expect(ganttColor({ ...ready, progress: { done: 3, total: 4, percent: 75 } })).toBe('danger');
  });
});
