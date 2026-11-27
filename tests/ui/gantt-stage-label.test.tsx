/** H-B11: a stage piece on the project timeline shows its name as text when it fits. */
import { describe, expect, it } from 'bun:test';
import type { ProjectListPhase } from '@server/project/project-plan.dto';
import {
  STAGE_LABEL_MIN_REM,
  STAGE_LABEL_STYLE,
  stageLabelFits,
} from '../../app/components/projects/gantt-style';
import { ProjectGantt } from '../../app/components/projects/ProjectGantt';
import { item, render, TODAY } from './project-fixtures';

const phase = (over: Partial<ProjectListPhase> = {}): ProjectListPhase => ({
  id: 'ph-1',
  name: 'Desain',
  startDate: '2026-10-01',
  endDate: '2026-10-10',
  status: 'done',
  ...over,
}); // test-only

const gantt = (phases: ProjectListPhase[]) => {
  const items = [item({ id: 'p-bar', plan: { phases, milestones: [] } })];
  return render(
    <ProjectGantt
      items={items}
      total={items.length}
      today={TODAY}
      empty={<p>kosong</p>}
      hasMore={false}
      loadingMore={false}
      onMore={() => undefined}
    />,
  );
};

/** The whole `<a ...>…</a>` of the stage labelled `name`. */
function stageLink(html: string, name: string): string {
  const m = new RegExp(`<a [^>]*aria-label="Tahap ${name}[^"]*"[^>]*>(.*?)</a>`).exec(html);
  if (!m) throw new Error(`No stage "${name}"`);
  return m[0];
}

describe('stageLabelFits', () => {
  it('needs the piece to be at least STAGE_LABEL_MIN_REM wide on the drawn timeline', () => {
    expect(stageLabelFits(10, STAGE_LABEL_MIN_REM * 10)).toBe(true);
    expect(stageLabelFits(9.9, STAGE_LABEL_MIN_REM * 10)).toBe(false);
    expect(stageLabelFits(50, 36)).toBe(true);
    expect(stageLabelFits(1, 36)).toBe(false);
  });
});

describe('stage name on the Gantt bar', () => {
  it('writes a wide stage name inside its piece, and keeps the aria-label and title', async () => {
    const html = await gantt([phase({ name: 'Desain dapur lengkap' })]);
    const link = stageLink(html, 'Desain dapur lengkap');
    expect(link).toContain('aria-label="Tahap Desain dapur lengkap: 1 Okt 2026 sampai 10 Okt 2026');
    expect(link).toContain('title="Tahap Desain dapur lengkap');
    expect(link).toMatch(/<span [^>]*aria-hidden="true"[^>]*>Desain dapur lengkap<\/span>/);
  });

  it('cuts a long name with an ellipsis instead of spilling out of the piece', async () => {
    const html = await gantt([phase()]);
    const span = /<span style="([^"]*)"[^>]*aria-hidden="true"[^>]*>Desain<\/span>/.exec(
      stageLink(html, 'Desain'),
    );
    expect(span?.[1]).toContain('text-overflow:ellipsis');
    expect(span?.[1]).toContain('white-space:nowrap');
    expect(span?.[1]).toContain('overflow:hidden');
  });

  it('leaves a piece too narrow for text without it, still labelled for assistive technology', async () => {
    const html = await gantt([
      phase({ id: 'a', name: 'Lebar' }),
      phase({ id: 'b', name: 'Sempit', startDate: '2026-10-11', endDate: '2026-10-11' }),
    ]);
    expect(stageLink(html, 'Lebar')).toContain('>Lebar</span>');
    const narrow = stageLink(html, 'Sempit');
    expect(narrow).toContain('aria-label="Tahap Sempit');
    expect(narrow).not.toContain('<span');
  });

  it('paints the name chip with the body-text-on-surface pair the contrast test guards', () => {
    expect(STAGE_LABEL_STYLE.color).toBe('var(--mantine-color-text)');
    expect(STAGE_LABEL_STYLE.background).toBe('var(--mantine-color-body)');
  });
});
