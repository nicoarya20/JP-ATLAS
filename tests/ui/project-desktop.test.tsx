/** Desktop project list: headline tiles (counts double as filters) and the grid tile card. */
import { describe, expect, it } from 'bun:test';
import { ProjectGrid } from '../../app/components/projects/ProjectGrid';
import { ProjectStatTiles, statTiles } from '../../app/components/projects/ProjectStatTiles';
import { ProjectTile } from '../../app/components/projects/ProjectTile';
import { projectsId } from '../../app/i18n/projects.id';
import { DEFAULT_PROJECT_FILTERS, type ProjectFilters } from '../../app/lib/projects-filters';
import { anchors, item, render, TODAY } from './project-fixtures';

const STAT_TILES_COPY = projectsId.statTiles;
const STAT_TILES = statTiles(STAT_TILES_COPY, { active: 'Berjalan', completed: 'Selesai' });
const STATS = { total: 1234, active: 8, completed: 5, attention: 2 };
const filters = (over: Partial<ProjectFilters> = {}): ProjectFilters => ({
  ...DEFAULT_PROJECT_FILTERS,
  ...over,
});
const tiles = (stats: typeof STATS | undefined, f = filters()) =>
  render(<ProjectStatTiles stats={stats} filters={f} onChange={() => {}} />);
const pressed = (html: string) =>
  [...html.matchAll(/<button[^>]*aria-pressed="true"[\s\S]*?<\/button>/g)].map((m) => m[0]);

describe('ProjectStatTiles', () => {
  it('shows the four counts with their labels, formatted for Indonesian', async () => {
    const html = await tiles(STATS);
    expect(html).toContain('1.234');
    for (const label of ['Semua proyek', 'Berjalan', 'Selesai', 'Perlu perhatian']) {
      expect(html).toContain(label);
    }
  });

  it('is a desktop-only group, so the phone layout is unchanged', async () => {
    const html = await tiles(STATS);
    expect(html).toMatch(/class="[^"]*mantine-visible-from-sm[^"]*"[^>]*role="group"/);
    expect(html).toContain(`aria-label="${STAT_TILES_COPY.label}"`);
  });

  it('marks exactly the tile of the active filter as pressed', async () => {
    expect(pressed(await tiles(STATS))).toHaveLength(1);
    expect(pressed(await tiles(STATS))[0]).toContain('Semua proyek');
    expect(pressed(await tiles(STATS, filters({ status: 'selesai' })))[0]).toContain('Selesai');
    const attention = pressed(await tiles(STATS, filters({ status: null, perhatian: true })));
    expect(attention).toHaveLength(1);
    expect(attention[0]).toContain('Perlu perhatian');
  });

  it('reads "—" when the counts could not be loaded, and still offers the filters', async () => {
    const html = await tiles(undefined);
    expect(html.split(STAT_TILES_COPY.unknown).length - 1).toBe(4);
    expect(html).toContain(STAT_TILES_COPY.unknownHint);
  });

  it('maps each tile to the same URL change as its filter chip', () => {
    const by = Object.fromEntries(STAT_TILES.map((t) => [t.key, t.patch]));
    expect(by.active).toEqual({ status: 'berjalan', perhatian: null });
    expect(by.completed).toEqual({ status: 'selesai', perhatian: null });
    expect(by.attention).toEqual({ perhatian: '1', status: null });
    expect(by.total).toEqual({ status: '', perhatian: null });
  });
});

describe('ProjectTile (Teamify card)', () => {
  it('shows mark, days left, name as a heading link, badges, task count, progress and lead', async () => {
    const html = await render(<ProjectTile project={item({ priority: 'high' })} today={TODAY} />);
    expect(html).toContain('>Re<'); // initials mark of "Renovasi Dapur"
    expect(html).toContain('24 hari lagi'); // due 31 Oct, today 7 Oct
    expect(html).toMatch(/<h2[^>]*>[\s\S]*Renovasi Dapur[\s\S]*<\/h2>/);
    expect(anchors(html).map((a) => a.href)).toEqual(['/app/projects/p-1']);
    for (const text of ['Berjalan', 'Tinggi', 'Perlu perhatian', '1 tugas penting terlambat']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('Tugas selesai: ');
    expect(html).toContain('01 / 06');
    expect(html).toContain('17%');
    expect(html).toContain('Dodi');
    // The whole card is the click area; the phone card's button is not repeated here.
    expect(html).not.toContain('Buka proyek');
  });

  it('flags a late project in the chip and drops the chip once the project is done', async () => {
    const late = await render(
      <ProjectTile project={item({ dueDate: '2026-10-01' })} today={TODAY} />,
    );
    expect(late).toContain('terlambat 6 hari');
    const done = await render(
      <ProjectTile project={item({ status: 'completed', condition: null })} today={TODAY} />,
    );
    expect(done).not.toContain('hari lagi');
    expect(done).not.toContain('Perlu perhatian');
    expect(done).toContain('Selesai');
  });

  it('says "Belum ada tugas" instead of 0% for a project without tasks', async () => {
    const html = await render(
      <ProjectTile
        project={item({ progress: { done: 0, total: 0, percent: null } })}
        today={TODAY}
      />,
    );
    expect(html).toContain('Belum ada tugas');
    expect(html).toContain('00 / 00');
  });
});

describe('ProjectGrid', () => {
  it('renders desktop tiles from sm and keeps the phone cards below sm', async () => {
    const html = await render(
      <ProjectGrid
        items={[item()]}
        total={1}
        today={TODAY}
        empty={null}
        hasMore={false}
        loadingMore={false}
        onMore={() => {}}
      />,
    );
    expect(html).toMatch(/mantine-visible-from-sm[^"]*"[^>]*role="list"/);
    expect(html).toMatch(/mantine-hidden-from-sm[^"]*"[^>]*role="list"/);
    // One "Buka proyek" button: the phone card's.
    expect(html.split('Buka proyek').length - 1).toBe(1);
  });
});
