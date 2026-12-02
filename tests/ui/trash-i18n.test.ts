/** Trash in two languages: Indonesian unchanged, English natural (area D). */
import { describe, expect, it } from 'bun:test';
import { purgeDialogText } from '../../app/components/trash/trash-purge';
import { trashConfirmText } from '../../app/components/trash/useTrashActions';
import { NAMESPACES } from '../../app/i18n';
import type { TrashItem } from '../../app/lib/trash-api';
import { describeItem, tabOptions } from '../../app/lib/trash-view';

const counts = { project: 1, task: 3, event: 1 }; // test-only
const event: TrashItem = {
  kind: 'event',
  id: 'e1',
  title: 'Weekly sync',
  project: { id: 'p1', name: 'Atlas' },
  projectInTrash: false,
  blockedBy: null,
  deletedAt: '2026-10-05T03:00:00.000Z',
  deletedBy: { id: 'u1', name: 'Dodi' },
  daysLeft: 28,
  can: { restore: true },
} as unknown as TrashItem; // test-only fixture, trimmed to what the card reads

describe('Trash copy by language', () => {
  it('names the tabs in each language', () => {
    expect(tabOptions(counts).map((t) => t.label)).toEqual([
      'Semua (5)',
      'Proyek (1)',
      'Tugas (3)',
      'Acara (1)',
    ]);
    expect(tabOptions(counts, 'en').map((t) => t.label)).toEqual([
      'All (5)',
      'Projects (1)',
      'Tasks (3)',
      'Events (1)',
    ]);
  });

  it('words a card and its labels', () => {
    const id = describeItem(event);
    expect(id.info).toBe('Proyek Atlas · Dihapus oleh Dodi · 5 Okt · Sisa 28 hari');
    expect(id.restoreLabel).toBe('Pulihkan acara Weekly sync');
    const en = describeItem(event, 'en');
    expect(en.chip).toBe('Event');
    expect(en.info).toBe('Project Atlas · Deleted by Dodi · 5 Oct · 28 days left');
    expect(en.purgeLabel).toBe('Permanently delete event Weekly sync');
  });

  it('keeps the confirm dialogs imperative in English', () => {
    const target = { id: 'p1', name: 'Atlas', tasks: 2 }; // test-only
    expect(trashConfirmText(target, '2026-10-05', 'en').title).toBe('Delete project "Atlas"?');
    expect(trashConfirmText(target, '2026-10-05').title).toBe('Hapus proyek "Atlas"?');
    expect(purgeDialogText(event, 'en').title).toBe('Permanently delete event "Weekly sync"?');
    expect(NAMESPACES.trash.en.purge.confirm).toBe('Delete permanently');
  });
});
