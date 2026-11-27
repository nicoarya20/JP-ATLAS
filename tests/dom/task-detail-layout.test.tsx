/**
 * Task detail body (DOM, audit D-01/D-04): from `md` up the content takes 8 of 12 columns and the
 * facts panel the other 4 on the right; below `md` both are full width with the facts first. The
 * section titles are h2 under the task's h1.
 */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { TaskChecklist } from '../../app/components/tasks/TaskChecklist';
import { TaskDetailLayout } from '../../app/components/tasks/TaskDetailLayout';
import { type TaskFactsData, TaskFactsPanel } from '../../app/components/tasks/TaskFactsPanel';
import { CHECKLIST_COPY } from '../../app/components/tasks/task-body.copy';
import { DETAIL_COPY } from '../../app/components/tasks/tasks.copy';
import { renderDom, setupDomFile, within } from '../support/dom-render';

setupDomFile();

const TODAY = '2026-10-07'; // test-only
const TASK: TaskFactsData = {
  status: 'in_progress',
  dueDate: '2026-10-09',
  startDate: '2026-10-01',
  assignee: { id: 'u-1', name: 'Dodi' },
  creator: null,
  project: { id: 'p-1', name: 'Renovasi Dapur', status: 'active' },
  phase: { id: 'ph-1', name: 'Pondasi' },
  kind: { id: 'k-1', name: 'Pekerjaan', baseKind: 'task' },
}; // test-only

const page = (scale = 1) =>
  renderDom(
    <TaskDetailLayout facts={<TaskFactsPanel task={TASK} today={TODAY} />}>
      <TaskChecklist taskRef="7" canEdit={false} checklist={{ done: 0, total: 0, items: [] }} />
    </TaskDetailLayout>,
    { scale },
  );

/** The responsive rules Mantine generated for a grid column: below every breakpoint, and inside `md`. */
function columnRules(col: Element) {
  const cls = [...col.classList].find((c) => c.startsWith('__m__-'));
  const css = [...document.querySelectorAll('style')]
    .map((s) => s.textContent ?? '')
    .find((t) => cls !== undefined && t.startsWith(`.${cls}{`));
  if (!css) throw new Error('no generated style for the grid column');
  const at = css.indexOf('@media');
  return { base: css.slice(0, at), md: css.slice(at), media: /@media\(([^)]*)\)/.exec(css)?.[1] };
}

const columnOf = (el: Element) => {
  const col = el.closest('.mantine-Grid-col');
  if (!col) throw new Error('not inside a grid column');
  return col;
};

describe('TaskDetailLayout', () => {
  test('the facts panel is a labelled region holding the facts as term and value', async () => {
    const { screen } = await page();
    const panel = screen.getByRole('complementary', { name: DETAIL_COPY.factsLabel });
    const terms = within(panel)
      .getAllByRole('term')
      .map((t) => t.textContent);
    expect(terms).toEqual([
      DETAIL_COPY.project,
      DETAIL_COPY.phase,
      DETAIL_COPY.assignee,
      DETAIL_COPY.start,
      DETAIL_COPY.due,
      DETAIL_COPY.kind,
      DETAIL_COPY.creator,
    ]);
    expect(within(panel).getByRole('link', { name: 'Pondasi' }).getAttribute('href')).toBe(
      '/app/projects/p-1/phases',
    );
    expect(within(panel).getByText(DETAIL_COPY.deletedUser)).toBeTruthy();
  });

  test('from md the content is 8 columns on the left and the panel 4 on the right', async () => {
    const { screen } = await page();
    const panel = columnRules(columnOf(screen.getByRole('complementary')));
    const content = columnRules(
      columnOf(screen.getByRole('heading', { level: 2, name: CHECKLIST_COPY.title })),
    );
    expect(panel.media).toBe('min-width: 62em');
    expect(panel.md).toContain('--col-order:2');
    expect(panel.md).toContain('--col-flex-basis:calc(33.3');
    expect(content.md).toContain('--col-order:1');
    expect(content.md).toContain('--col-flex-basis:calc(66.6');
  });

  test('below md it is one column, facts first as before', async () => {
    const { screen } = await page();
    const panelCol = columnOf(screen.getByRole('complementary'));
    const contentCol = columnOf(screen.getByRole('heading', { level: 2 }));
    expect(columnRules(panelCol).base).toContain('--col-flex-basis:100%');
    expect(columnRules(contentCol).base).toContain('--col-flex-basis:100%');
    expect(columnRules(panelCol).base).toContain('--col-order:1');
    expect(columnRules(contentCol).base).toContain('--col-order:2');
    // Facts come first in the markup too, so a screen reader meets them in the same order as a phone.
    expect(
      panelCol.compareDocumentPosition(contentCol) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test('the md switch follows the text-size scale, so 1.5× text gets the single column longer', async () => {
    const { screen } = await page(1.5);
    const rules = columnRules(columnOf(screen.getByRole('complementary')));
    expect(rules.media).not.toBe('min-width: 62em');
    expect(rules.md).toContain('--col-order:2');
  });

  test('section titles are h2, never skipping from the h1 to h3 (D-04)', async () => {
    const { screen } = await page();
    expect(screen.queryAllByRole('heading', { level: 3 })).toEqual([]);
    expect(screen.getByRole('heading', { level: 2, name: CHECKLIST_COPY.title })).toBeTruthy();
  });
});
