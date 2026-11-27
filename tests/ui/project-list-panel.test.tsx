import { describe, expect, it } from 'bun:test';
import { ProjectListPanel } from '../../app/components/projects/ProjectListPanel';
import { GANTT_COPY } from '../../app/components/projects/projects.copy';
import { parseProjectFilters } from '../../app/lib/projects-filters';
import type { useProjectPages } from '../../app/lib/use-project-list';
import { item, render, TODAY } from './project-fixtures';

type Pages = ReturnType<typeof useProjectPages>;

/** Only the fields the panel reads; the real hook is react-query's infinite query. */
const pages = {
  data: { pages: [{ items: [item()], total: 1, page: 1, limit: 20, nextCursor: null }] },
  isError: false,
  error: null,
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: () => Promise.resolve(),
} as unknown as Pages; // test-only

const panel = (qs: string) =>
  render(
    <ProjectListPanel
      filters={parseProjectFilters(new URLSearchParams(qs))}
      onChange={() => undefined}
      pages={pages}
      canSeeAll
      canCreate
      today={TODAY}
      createTo="/app/projects/new"
    />,
  );

describe('ProjectListPanel', () => {
  it('says the default Gantt leaves Selesai and Dibatalkan out (H-I4)', async () => {
    expect(await panel('tampilan=gantt')).toContain(GANTT_COPY.settledHidden);
  });

  it('has no such note in other views or once a status is chosen', async () => {
    for (const qs of ['', 'tampilan=grid', 'tampilan=gantt&status=selesai']) {
      expect(await panel(qs)).not.toContain(GANTT_COPY.settledHidden);
    }
  });
});
