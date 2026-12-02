import {
  ActionIcon,
  Alert,
  Anchor,
  AppShell,
  Badge,
  Box,
  Burger,
  Button,
  Divider,
  Group,
  ScrollArea,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import type { Role } from '@server/permissions';
import type { ShellAnnouncement } from '@server/settings-announcement';
import type { Branding } from '@server/settings-branding';
import { type ReactNode, useEffect, useState } from 'react';
import { FiAlertTriangle, FiCornerUpLeft, FiInfo, FiTool, FiXOctagon, FiZap } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import type { AppUser } from '~/lib/app-context';
import { authClient, useSession } from '~/lib/auth-client';
import { BrandHeader, EnvBadge } from './frame/BrandHeader';
import { DesktopTopbar } from './frame/DesktopTopbar';
import { NavList } from './frame/NavList';
import {
  homePath,
  type NavBadge,
  type NavGroup,
  type NavItem,
  normalizeNav,
  withBadges,
} from './frame/nav';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

export type { NavBadge, NavGroup, NavItem } from './frame/nav';

// Written to cookie so the server can read it on next request (no SSR flash).
const COOKIE = 'mk-sidebar-collapsed';
// Teamify-style flat white sidebar: expanded fits the brand beside the collapse icon and a nav pill
// with its arrow; collapsed fits one 34 px icon with the panel padding.
const WIDTH_EXPANDED = 260;
const WIDTH_COLLAPSED = 76;
/** Footer badge must never eat the name — short labels, full role in the tooltip. */
const ROLE_SHORT: Record<string, string> = {
  'super-admin': 'Super',
  admin: 'Admin',
  project_manager: 'PM',
  member: 'Anggota',
};

type Props = {
  /** Flat list or labeled groups. */
  navItems: NavItem[] | NavGroup[];
  role: Role;
  user: AppUser;
  badgeColor: string;
  children: ReactNode;
  /** Cross-area links ("other apps"), pinned below primary nav. */
  secondaryNav?: NavItem[];
  /** Area name shown under the brand and in the mobile header (e.g. "Dev Console"). */
  consoleLabel?: string;
  /** Live counters keyed by route path, resolved in the layout loader. */
  navBadges?: Record<string, NavBadge>;
  /** Notification bell: shown in the desktop top bar and the mobile header; areas without one omit it. */
  bell?: ReactNode;
  /** Global search in the desktop top bar; areas without one omit it. */
  search?: ReactNode;
  /** Primary action(s) in the desktop top bar, e.g. the "+ Tambah" quick-create menu. */
  actions?: ReactNode;
  /** Extra controls in the mobile header beside the bell (the desktop top bar uses `actions`). */
  mobileActions?: ReactNode;
  env?: string;
  version?: string;
  /** App name/tagline from settings (defaults to Simple PM). */
  branding?: Branding;
  /** Show the maintenance banner to admins who can still use the app. */
  maintenance?: boolean;
  /** Office-wide announcement resolved by frameInfo(); null = nothing to show (AD-05). */
  announcement?: ShellAnnouncement | null;
  /**
   * Server-resolved initial collapsed state (read from cookie in the layout
   * loader). Lets the server render the correct sidebar width immediately,
   * preventing the expand→collapse flash on hard reload.
   */
  initialCollapsed?: boolean;
};

/**
 * Sidebar-only shell shared by every per-role area layout. Primary nav scrolls
 * in the grow section; cross-area links, theme toggle and the account switcher
 * are pinned to the bottom. Collapse state lives in a cookie so the server
 * renders the right width on hard reload.
 */
export function AppFrame(props: Props) {
  const {
    role,
    user,
    badgeColor,
    children,
    consoleLabel,
    env,
    version,
    branding,
    maintenance,
    announcement,
    bell,
    search,
    actions,
    mobileActions,
    initialCollapsed = false,
  } = props;
  const t = useT('shell');
  const common = useT('common');
  const frameCopy = t.frame;
  const appName = branding?.appName ?? 'Simple PM';
  const [mobileOpened, { toggle: toggleMobile, close: closeMobile }] = useDisclosure();
  // Initialized from server-resolved value — no useEffect needed, no flash.
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const { data } = useSession();
  const impersonating = Boolean(
    (data?.session as { impersonatedBy?: string } | undefined)?.impersonatedBy,
  );
  const groups = withBadges(normalizeNav(props.navItems), props.navBadges);
  const secondary = normalizeNav(props.secondaryNav);
  const home = homePath(groups);

  function toggleCollapsed() {
    setCollapsed((c) => {
      const next = !c;
      // Cookie persists across hard reloads; server reads it in layout loaders.
      // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API is async/Promise-based; document.cookie is intentional for synchronous set.
      document.cookie = `${COOKIE}=${next ? '1' : '0'};path=/;max-age=${365 * 24 * 3600};SameSite=Lax`;
      return next;
    });
  }

  const roleBadge = (
    <Tooltip label={common.frame.roleTooltip(role)} withArrow>
      <Badge size="xs" variant="light" color={badgeColor} style={{ flexShrink: 0 }}>
        {role === 'member' ? frameCopy.roleMember : (ROLE_SHORT[role] ?? role)}
      </Badge>
    </Tooltip>
  );
  // Phones keep bell + theme in the drawer header; desktop moves them to the top bar.
  const drawerIcons = collapsed ? (
    <Stack gap={4} align="center" hiddenFrom="sm">
      {bell}
      <ThemeToggle collapsed />
    </Stack>
  ) : (
    <Group gap={4} wrap="nowrap" hiddenFrom="sm">
      {bell}
      <ThemeToggle collapsed />
    </Group>
  );

  async function stopImpersonating() {
    await authClient.admin.stopImpersonating();
    window.location.assign('/go');
  }

  return (
    <AppShell
      header={{ height: { base: 52, sm: 0 } }}
      navbar={{
        width: collapsed ? WIDTH_COLLAPSED : WIDTH_EXPANDED,
        breakpoint: 'sm',
        collapsed: { mobile: !mobileOpened },
      }}
      padding="md"
    >
      {/* Mobile-only top header — provides space + burger so content never overlaps */}
      <AppShell.Header withBorder={false} hiddenFrom="sm">
        <Group h="100%" px="md" gap="sm" wrap="nowrap">
          <Burger
            opened={mobileOpened}
            onClick={toggleMobile}
            size="sm"
            aria-label={frameCopy.openNavigation}
          />
          <Link to={home} style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
            <Group gap={6} wrap="nowrap">
              <FiZap size="1.25em" />
              <Text fw={700} truncate>
                {appName}
              </Text>
              {consoleLabel && (
                <Text size="xs" c="dimmed" truncate>
                  · {consoleLabel}
                </Text>
              )}
              <EnvBadge env={env} />
            </Group>
          </Link>
          {(bell || mobileActions) && (
            <Group gap="xs" wrap="nowrap" style={{ marginLeft: 'auto', flexShrink: 0 }}>
              {mobileActions}
              {bell}
            </Group>
          )}
        </Group>
      </AppShell.Header>

      {/* Flat white panel against the grey canvas, a hairline on its right (Teamify). */}
      <AppShell.Navbar
        p={collapsed ? 'sm' : 'md'}
        bg="var(--mantine-color-body)"
        style={{ borderColor: 'var(--jp-line)' }}
      >
        <Box h="100%" style={{ display: 'flex', flexDirection: 'column' }}>
          <AppShell.Section>
            <BrandHeader
              collapsed={collapsed}
              onToggle={toggleCollapsed}
              homePath={home}
              consoleLabel={consoleLabel}
              env={env}
              version={version}
              extra={drawerIcons}
              appName={appName}
            />
          </AppShell.Section>

          {impersonating && (
            <AppShell.Section mt="sm">
              {collapsed ? (
                <Tooltip label={frameCopy.stopImpersonating} position="right" withArrow>
                  <ActionIcon
                    variant="light"
                    color="orange"
                    size="lg"
                    mx="auto"
                    display="block"
                    onClick={stopImpersonating}
                    aria-label={frameCopy.stopImpersonating}
                  >
                    <FiCornerUpLeft size="1.25em" />
                  </ActionIcon>
                </Tooltip>
              ) : (
                <Button
                  fullWidth
                  size="xs"
                  variant="light"
                  color="orange"
                  leftSection={<FiCornerUpLeft size="1.25em" />}
                  onClick={stopImpersonating}
                >
                  {frameCopy.stopImpersonating}
                </Button>
              )}
            </AppShell.Section>
          )}

          <AppShell.Section
            grow
            my="md"
            component={ScrollArea}
            type="hover"
            scrollbarSize={6}
            offsetScrollbars={false}
          >
            <NavList groups={groups} collapsed={collapsed} onNavigate={closeMobile} />
          </AppShell.Section>

          {secondary.length > 0 && (
            <AppShell.Section mb="sm">
              <Divider mb="sm" />
              <NavList
                groups={[
                  { label: collapsed ? undefined : t.nav.otherAreas, items: secondary[0].items },
                ]}
                collapsed={collapsed}
                onNavigate={closeMobile}
              />
            </AppShell.Section>
          )}

          {/* Desktop shows the account in the top bar; the drawer keeps it at the bottom. */}
          <AppShell.Section hiddenFrom="sm">
            <Divider mb={4} />
            <UserMenu user={user} collapsed={collapsed} roleBadge={roleBadge} />
          </AppShell.Section>
        </Box>
      </AppShell.Navbar>

      <AppShell.Main>
        <DesktopTopbar
          search={search}
          actions={actions}
          bell={bell}
          account={<UserMenu user={user} placement="topbar" roleBadge={roleBadge} />}
        />
        {/* Announcement first: it is the office-wide message every signed-in reader is meant to
            see (and may be pinned unmissable), while the maintenance banner below is an operational
            note shown only to the privileged roles who can still use the console. */}
        {announcement && <AnnouncementBanner announcement={announcement} />}
        {maintenance && (
          <Alert
            color="orange"
            variant="filled"
            icon={<FiTool size="1.25em" />}
            mb="md"
            title={common.frame.maintenanceTitle}
          >
            {common.frame.maintenanceBody}{' '}
            <Anchor c="white" underline="always" component={Link} to="/dev/settings">
              {common.frame.maintenanceLink}
            </Anchor>
          </Alert>
        )}
        {children}
      </AppShell.Main>
    </AppShell>
  );
}

/** localStorage key holding the signature of the announcement this reader has already closed. */
const ANNOUNCEMENT_DISMISS_KEY = 'mk-announcement-dismissed';

/** Tone → Mantine colour (role-aliased) + icon; the three levels of settings-announcement.ts. */
const ANNOUNCEMENT_TONE: Record<
  ShellAnnouncement['level'],
  { color: string; Icon: typeof FiInfo }
> = {
  info: { color: 'blue', Icon: FiInfo },
  warn: { color: 'yellow', Icon: FiAlertTriangle },
  danger: { color: 'red', Icon: FiXOctagon },
};

/**
 * A stable short signature of an announcement's content (djb2 → base36). A reader's dismissal is
 * remembered against this, so editing the text or the tone brings the banner back for everyone —
 * the "muncul lagi sampai isinya diubah" rule — without needing a server-side per-reader record.
 */
export function announcementSignature(a: Pick<ShellAnnouncement, 'text' | 'level'>): string {
  const input = `${a.level}:${a.text}`;
  let hash = 5381;
  for (let i = 0; i < input.length; i++) hash = ((hash << 5) + hash + input.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

/**
 * Office-wide banner shown in every signed-in area (never on landing/login, which do not render
 * AppFrame). Dismissal is per-reader and per-content: it lives in localStorage, so it survives
 * reloads on this device only and resets the moment the announcement changes. A non-dismissible
 * banner (past its `dismissibleUntil`) carries no close button and ignores any stored dismissal.
 */
function AnnouncementBanner({ announcement }: { announcement: ShellAnnouncement }) {
  const closeLabel = useT('shell').frame.closeAnnouncement;
  const signature = announcementSignature(announcement);
  // Starts shown so SSR and the first client render agree (no hydration mismatch); the effect then
  // hides it if this reader had already closed this exact content.
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!announcement.dismissible) return;
    try {
      setDismissed(localStorage.getItem(ANNOUNCEMENT_DISMISS_KEY) === signature);
    } catch {
      // Private mode or blocked storage: show the banner rather than throw.
    }
  }, [signature, announcement.dismissible]);

  if (announcement.dismissible && dismissed) return null;
  const { color, Icon } = ANNOUNCEMENT_TONE[announcement.level] ?? ANNOUNCEMENT_TONE.info;
  return (
    <Alert
      color={color}
      variant="light"
      radius="md"
      mb="md"
      icon={<Icon size="1.25em" aria-hidden />}
      withCloseButton={announcement.dismissible}
      closeButtonLabel={closeLabel}
      onClose={() => {
        try {
          localStorage.setItem(ANNOUNCEMENT_DISMISS_KEY, signature);
        } catch {
          // Ignore: a failed write just means the banner reappears on the next load.
        }
        setDismissed(true);
      }}
    >
      {announcement.text}
    </Alert>
  );
}
