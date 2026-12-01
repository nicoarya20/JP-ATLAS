/** "Hapus permanen" on the Trash page (QC-12): shown only for `can.purge`, T3 dialog with the name typed back. */
import { describe, expect, it } from 'bun:test';
import { DENY_UI } from '@server/access/decision';
import { PurgeForm } from '../../app/components/trash/PurgeForm';
import { TrashItemCard } from '../../app/components/trash/TrashItemCard';
import { TRASH_PURGE_COPY } from '../../app/components/trash/trash.copy';
import {
  purgeControl,
  purgeDialogText,
  purgeName,
  purgeNameMatches,
} from '../../app/components/trash/trash-purge';
import type { TrashItem, TrashProjectItem, TrashTaskItem } from '../../app/lib/trash-api';
import { describeItem } from '../../app/lib/trash-view';
import { renderUi } from '../support/render-ui';

const timing = {
  deletedAt: '2026-10-06T03:00:00.000Z', // test-only
  restorableUntil: '2026-11-04',
  daysLeft: 29,
  deletedBy: { id: 'u-1', name: 'Nico' },
};
const project = (over: Partial<TrashProjectItem> = {}): TrashProjectItem => ({
  ...timing,
  kind: 'project',
  id: 'p-2',
  name: 'Uji coba aplikasi lansia',
  cascade: { tasks: 8, events: 2 },
  can: { restore: true, purge: true },
  ...over,
});
const task = (over: Partial<TrashTaskItem> = {}): TrashTaskItem => ({
  ...timing,
  kind: 'task',
  id: 't-1',
  number: 21,
  title: 'Tes duplikat login',
  project: { id: 'p-1', name: 'Atlas' },
  blockedBy: null,
  projectInTrash: false,
  can: { restore: true, purge: true },
  ...over,
});

const card = (item: TrashItem, over: Partial<Parameters<typeof TrashItemCard>[0]> = {}) =>
  renderUi(
    <TrashItemCard
      item={item}
      restoring={false}
      busyElsewhere={false}
      highlighted={false}
      onRestore={() => {}}
      onViewProject={() => {}}
      {...over}
    />,
  );

const PURGE_BUTTON = /<button[^>]*aria-label="Hapus permanen[^"]*"[^>]*>/;

describe('purgeControl', () => {
  it('hides the button without can.purge and for ROLE_CANNOT_PURGE, greys it out when impersonating', () => {
    expect(purgeControl(undefined)).toEqual({ show: false });
    expect(purgeControl('ROLE_CANNOT_PURGE')).toEqual({ show: false });
    expect(purgeControl(true)).toEqual({ show: true, reason: null });
    expect(purgeControl('IMPERSONATING')).toEqual({
      show: true,
      reason: DENY_UI.IMPERSONATING.message,
    });
  });
});

describe('purge dialog text', () => {
  it('names what goes with a project', () => {
    const text = purgeDialogText(project());
    expect(text.title).toBe('Hapus permanen proyek "Uji coba aplikasi lansia"?');
    expect(text.impact).toBe(TRASH_PURGE_COPY.impactProject(8, 2));
    expect(text.impact).toContain('beserta 8 tugas dan 2 acara');
  });

  it('asks for the task title without its number', () => {
    expect(purgeName(task())).toBe('Tes duplikat login');
    expect(purgeDialogText(task()).impact).toBe(TRASH_PURGE_COPY.impactTask);
  });

  it('accepts only the exact name, forgiving surrounding spaces', () => {
    expect(purgeNameMatches('  Tes duplikat login ', 'Tes duplikat login')).toBe(true);
    expect(purgeNameMatches('tes duplikat login', 'Tes duplikat login')).toBe(false);
    expect(purgeNameMatches('Tes duplikat', 'Tes duplikat login')).toBe(false);
    expect(purgeNameMatches('', 'Tes duplikat login')).toBe(false);
  });

  it('labels the button with the row it deletes', () => {
    expect(describeItem(task()).purgeLabel).toBe('Hapus permanen tugas #21 Tes duplikat login');
  });
});

describe('TrashItemCard purge button', () => {
  it('shows "Hapus permanen" next to Pulihkan for an Admin', async () => {
    const out = await card(project());
    expect(out).toMatch(PURGE_BUTTON);
    expect(out).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="Hapus permanen/);
    expect(out).toContain(TRASH_PURGE_COPY.button);
    expect(out).toContain('Pulihkan');
  });

  it('has no purge button when the item carries no can.purge', async () => {
    const out = await card(task({ can: { restore: true } }));
    expect(out).not.toContain(TRASH_PURGE_COPY.button);
  });

  it('disables it while a restore runs', async () => {
    const out = await card(task(), { busyElsewhere: true });
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Hapus permanen/);
  });
});

describe('PurgeForm', () => {
  it('states the impact, the name to type and keeps the red button off until it matches', async () => {
    const html = await renderUi(<PurgeForm item={project()} onClose={() => {}} />);
    expect(html).toContain('beserta 8 tugas dan 2 acara');
    expect(html).toContain(TRASH_PURGE_COPY.irreversible);
    expect(html).toContain('<strong>Uji coba aplikasi lansia</strong>');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[\s\S]*?Hapus permanen/);
  });
});
