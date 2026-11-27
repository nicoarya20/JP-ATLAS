/**
 * H-I2: on /dashboard/users an account switched off through AD-16 reads "Nonaktif", apart from
 * "Diblokir". The desktop table, the mobile card list and the drawer all render this one badge.
 */
import { describe, expect, it } from 'bun:test';
import { DEACTIVATED_LABEL, StatusBadge } from '../../app/components/users/UserCells';
import type { AdminUser } from '../../app/lib/admin-users-api';
import { DEACTIVATED_REASON, isDeactivated } from '../../server/api/admin-users.deactivated';
import { renderUi } from '../support/render-ui';

const FUTURE = '2099-01-01T00:00:00Z'; // test-only

function user(over: Partial<AdminUser> = {}): AdminUser {
  return {
    id: 'u-1',
    name: 'Bu Ani',
    email: 'ani@example.test',
    emailVerified: true,
    image: null,
    role: 'member',
    banned: false,
    banReason: null,
    banExpires: null,
    approvalStatus: 'approved',
    approvalReason: null,
    createdAt: '2026-10-01T00:00:00Z',
    ...over,
  } as AdminUser;
}

const deactivated = user({ banned: true, banReason: DEACTIVATED_REASON });

describe('isDeactivated', () => {
  it('is a permanent ban with the fixed AD-16 reason, nothing else', () => {
    expect(isDeactivated(deactivated)).toBe(true);
    expect(isDeactivated({ ...deactivated, banReason: 'spam' })).toBe(false);
    expect(isDeactivated({ ...deactivated, banExpires: FUTURE })).toBe(false);
    expect(isDeactivated({ ...deactivated, banned: false })).toBe(false);
  });
});

describe('StatusBadge', () => {
  it('says Nonaktif for a deactivated account, not Diblokir', async () => {
    const html = await renderUi(<StatusBadge user={deactivated} />);
    expect(html).toContain(DEACTIVATED_LABEL);
    expect(html).not.toContain('Diblokir');
  });

  it('keeps Diblokir for an ordinary block, permanent or temporary', async () => {
    for (const u of [
      user({ banned: true, banReason: 'spam' }),
      user({ banned: true, banReason: DEACTIVATED_REASON, banExpires: FUTURE }),
    ]) {
      const html = await renderUi(<StatusBadge user={u} />);
      expect(html).toContain('Diblokir');
      expect(html).not.toContain(DEACTIVATED_LABEL);
    }
  });
});
