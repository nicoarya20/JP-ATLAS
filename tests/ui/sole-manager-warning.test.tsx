/** AD-17 dialog on /dashboard/users: the sole-manager warning and the gate in front of ban/reject/delete. */
import { afterAll, afterEach, describe, expect, it, spyOn } from 'bun:test';
import { modals } from '@mantine/modals';
import {
  SoleManagerWarning,
  unlessSoleManager,
} from '../../app/components/users/SoleManagerWarning';
import type { SoleManagerCheck } from '../../app/components/users/sole-manager';
import type { AdminUser } from '../../app/lib/admin-users-api';
import { renderUi } from '../support/render-ui';

const projects = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `Proyek ${i}` })); // test-only
const blocked: SoleManagerCheck = { soleManager: true, projects, total: 9 };
const free: SoleManagerCheck = { soleManager: false, projects: [], total: 0 };
const user = { id: 'u1', name: 'Rina' } as AdminUser; // test-only

describe('SoleManagerWarning', () => {
  it('states the count, lists five projects with links and the rest as a number', async () => {
    const html = await renderUi(
      <SoleManagerWarning check={blocked} action="ban" onClose={() => {}} />,
    );
    expect(html).toContain('Orang ini Pengelola tunggal di 9 proyek — alihkan dulu.');
    expect(html).toContain('href="/app/projects/p0"');
    expect(html).toContain('href="/app/projects/p4"');
    expect(html).not.toContain('Proyek 5');
    expect(html).toContain('dan 4 proyek lain');
    expect(html).toContain('href="/dashboard/projects"');
    expect(html).toContain('lalu blokir lagi');
  });

  it('words the reject case for a rejection', async () => {
    const html = await renderUi(
      <SoleManagerWarning check={blocked} action="reject" onClose={() => {}} />,
    );
    expect(html).toContain('lalu tolak lagi');
  });

  it('words the delete case for a Super-admin deleting the person (G-04)', async () => {
    const html = await renderUi(
      <SoleManagerWarning check={blocked} action="delete" onClose={() => {}} />,
    );
    expect(html).toContain('Bila dihapus sekarang');
    expect(html).toContain('lalu hapus lagi');
  });
});

describe('unlessSoleManager', () => {
  const open = spyOn(modals, 'open').mockImplementation(() => 'm1');
  afterEach(() => open.mockClear());
  afterAll(() => open.mockRestore());

  const run = async (check: SoleManagerCheck | null) => {
    const calls: Array<string | null> = [];
    let proceeded = false;
    await unlessSoleManager(
      user,
      'ban',
      () => {
        proceeded = true;
      },
      (id) => calls.push(id),
      async () => check,
    );
    return { calls, proceeded };
  };

  it('opens the form when the person manages no project alone', async () => {
    const r = await run(free);
    expect(r).toEqual({ calls: ['u1', null], proceeded: true });
    expect(open).not.toHaveBeenCalled();
  });

  it('opens the form when the check failed: the server still refuses with 409', async () => {
    expect((await run(null)).proceeded).toBe(true);
  });

  it('opens the warning instead of the form for a sole manager', async () => {
    const r = await run(blocked);
    expect(r.proceeded).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
