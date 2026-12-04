import { Avatar, Group, Loader, Menu, Text, UnstyledButton } from '@mantine/core';
import { modals } from '@mantine/modals';
import {
  type AccountOption,
  type DeviceSessionEntry,
  toAccountOptions,
} from '@server/session-accounts';
import { useState } from 'react';
import { FiChevronDown, FiLogOut, FiMoreVertical, FiPlus, FiSettings } from 'react-icons/fi';
import { useNavigate } from 'react-router';
import { clearAllPending } from '~/components/events/live-recording.session';
import { useRecordLeaveGuard } from '~/components/recording/record-anywhere.context';
import { useT } from '~/i18n';
import type { AppUser } from '~/lib/app-context';
import { authClient, signOut, useSession } from '~/lib/auth-client';
import { AccountIdentity, AccountMenuItem } from './account/AccountIdentity';

/** The top-bar chip never pushes the search box: long names truncate inside this width (px). */
const TOPBAR_CHIP_MAX_WIDTH = 280;

/**
 * Personal account settings. They belong to the person rather than to an area, so this menu
 * carries them in every area instead of the sidebar's "Area lain" group (P11 AD-01).
 */
export const ACCOUNT_SETTINGS = { to: '/app/settings', label: 'Pengaturan akun' } as const;

/**
 * Avatar + account switcher shared by every area layout. Switching lands on /go
 * so the target account's role decides its home (strict isolation), never a
 * hardcoded area.
 */
export function UserMenu({
  user,
  collapsed = false,
  roleBadge,
  placement = 'sidebar',
}: {
  user: AppUser;
  collapsed?: boolean;
  /** Role chip rendered next to the name (expanded) and in the menu header. */
  roleBadge?: React.ReactNode;
  /** `topbar`: compact chip that opens downward (desktop top bar); `sidebar`: full-width row opening right. */
  placement?: 'sidebar' | 'topbar';
}) {
  const t = useT('shell').userMenu;
  const SIGN_OUT_COPY = useT('account').signOut;
  const topbar = placement === 'topbar';
  const navigate = useNavigate();
  const { data } = useSession();
  const leaveGuard = useRecordLeaveGuard();
  const current = data?.user ?? user;

  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);

  async function loadAccounts() {
    setLoading(true);
    const { data: sessions } = await authClient.multiSession.listDeviceSessions();
    const activeToken = (data?.session as { token?: string } | undefined)?.token;
    setAccounts(toAccountOptions((sessions ?? []) as unknown as DeviceSessionEntry[], activeToken));
    setLoading(false);
  }

  async function switchAccount(token: string) {
    setSwitching(true);
    const { error } = await authClient.multiSession.setActive({ sessionToken: token });
    if (error) {
      setSwitching(false);
      return;
    }
    // Full reload through /go so loaders re-run and route to the new role's home.
    window.location.assign('/go');
  }

  // A running recording asks first (stop and send); once it finished, signing out needs no second dialog.
  async function askSignOut() {
    if (leaveGuard?.active) {
      if (await leaveGuard.confirmLeave('signOut')) await signOutAndLeave();
      return;
    }
    modals.openConfirmModal({
      title: SIGN_OUT_COPY.title,
      children: <Text size="sm">{SIGN_OUT_COPY.body}</Text>,
      labels: { confirm: SIGN_OUT_COPY.confirm, cancel: t.cancel },
      confirmProps: { color: 'red' },
      onConfirm: signOutAndLeave,
    });
  }

  async function signOutAndLeave() {
    await signOut();
    // Pending transcript inserts belong to this account; the next one must not inherit them.
    clearAllPending();
    navigate('/login');
  }

  return (
    <Menu
      position={topbar ? 'bottom-end' : 'right-end'}
      withArrow
      width={240}
      onOpen={loadAccounts}
    >
      <Menu.Target>
        <UnstyledButton
          style={{
            display: 'flex',
            justifyContent: collapsed ? 'center' : 'flex-start',
            width: topbar ? 'auto' : '100%',
            maxWidth: topbar ? TOPBAR_CHIP_MAX_WIDTH : undefined,
            padding: 8,
            borderRadius: 8,
          }}
          aria-label={t.accountMenu}
        >
          <Group gap="sm" wrap="nowrap" w="100%">
            <Avatar
              src={current.image}
              radius="xl"
              size={34}
              name={current.name}
              color="initials"
              imageProps={{ referrerPolicy: 'no-referrer' }}
              style={{ flexShrink: 0 }}
            />
            {!collapsed && (
              <>
                <AccountIdentity
                  name={current.name}
                  email={current.email}
                  nameWeight={500}
                  badge={roleBadge}
                />
                {topbar ? (
                  <FiChevronDown
                    size="1.25em"
                    style={{ flexShrink: 0, opacity: 0.6 }}
                    aria-hidden
                  />
                ) : (
                  <FiMoreVertical size="1.25em" style={{ flexShrink: 0, opacity: 0.4 }} />
                )}
              </>
            )}
          </Group>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label title={current.email}>
          <Group gap={6} wrap="nowrap">
            <Text truncate size="xs" style={{ minWidth: 0 }}>
              {current.email}
            </Text>
            {roleBadge}
          </Group>
        </Menu.Label>
        <Menu.Divider />
        <Menu.Item
          leftSection={<FiSettings size="1.25em" />}
          onClick={() => navigate(ACCOUNT_SETTINGS.to)}
        >
          {t.accountSettings}
        </Menu.Item>
        <Menu.Divider />
        <Menu.Label>{t.accounts}</Menu.Label>
        {loading ? (
          <Group justify="center" py="xs">
            <Loader size="xs" />
          </Group>
        ) : (
          accounts.map((acc) => (
            <AccountMenuItem
              key={acc.token}
              name={acc.name}
              email={acc.email}
              image={acc.image}
              active={acc.active}
              disabled={acc.active || switching}
              onClick={() => switchAccount(acc.token)}
            />
          ))
        )}
        <Menu.Item leftSection={<FiPlus size="1.25em" />} onClick={() => navigate('/login')}>
          {t.addAccount}
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<FiLogOut size="1.25em" />} onClick={askSignOut}>
          {t.signOut}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
