import { frameInfo } from '@server/app-info';
import { requireRole } from '@server/guard';
import { proxyHealth } from '@server/middleware/proxy-health';
import { ROLES } from '@server/permissions';
import { getSidebarCollapsed } from '@server/sidebar';
import { devSidebarBadges } from '@server/sidebar-badges';
import {
  FiBarChart2,
  FiBookOpen,
  FiClipboard,
  FiCpu,
  FiDatabase,
  FiEdit3,
  FiFileText,
  FiGrid,
  FiHome,
  FiKey,
  FiLayers,
  FiList,
  FiLogIn,
  FiMonitor,
  FiSettings,
  FiShield,
  FiTag,
  FiTerminal,
  FiTool,
  FiUsers,
} from 'react-icons/fi';
import { Outlet } from 'react-router';
import { AppFrame, type NavGroup, type NavItem } from '~/components/AppFrame';
import { AreaErrorBoundary } from '~/components/errors/AreaErrorBoundary';
import { ProxySetupBanner } from '~/components/frame/ProxySetupBanner';
import { LocaleProvider } from '~/i18n';
import type { AppContext } from '~/lib/app-context';
import type { Route } from './+types/layout';

export function meta(_: Route.MetaArgs) {
  return [{ title: 'Dev Console — Simple PM' }];
}

export const NAV: NavGroup[] = [
  {
    items: [
      { to: '/dev', label: 'Overview', icon: FiGrid, description: 'Ringkasan kondisi aplikasi' },
    ],
  },
  {
    label: 'Kelola',
    items: [
      {
        to: '/dev/users',
        label: 'Users',
        icon: FiUsers,
        description: 'Daftar user, role, ban, impersonasi',
      },
      {
        to: '/dev/sessions',
        label: 'Sessions',
        icon: FiMonitor,
        description: 'Perangkat yang sedang masuk, cabut sesi',
      },
      {
        to: '/dev/posts',
        label: 'Posts',
        icon: FiEdit3,
        description: 'Konten contoh: buat, edit, moderasi',
      },
      {
        to: '/dev/api-keys',
        label: 'API Keys',
        icon: FiKey,
        description: 'Kunci akses API: scope, rotasi, pemakaian',
      },
      {
        to: '/dev/db-schema',
        label: 'DB Schema',
        icon: FiDatabase,
        description: 'Diagram tabel dan relasi',
      },
      {
        to: '/dev/openapi',
        label: 'Spec OpenAPI',
        icon: FiBookOpen,
        description: 'Endpoint yang bisa dipanggil tiap API key',
      },
    ],
  },
  {
    label: 'Log & monitoring',
    items: [
      {
        to: '/dev/visits',
        label: 'Visitor Logs',
        icon: FiList,
        description: 'Kunjungan halaman, lokasi, perangkat',
      },
      {
        to: '/dev/login-logs',
        label: 'Login Logs',
        icon: FiLogIn,
        description: 'Siapa masuk, lewat apa, dari mana',
      },
      {
        to: '/dev/rate-limit-logs',
        label: 'Rate Limits',
        icon: FiShield,
        description: 'Request yang ditolak limiter',
      },
      {
        to: '/dev/server-logs',
        label: 'Server Logs',
        icon: FiTerminal,
        description: 'Error dan warning proses server',
      },
      {
        to: '/dev/audit',
        label: 'Audit Log',
        icon: FiClipboard,
        description: 'Jejak aksi admin: role, ban, settings, purge',
      },
      {
        to: '/dev/file-health',
        label: 'File Health',
        icon: FiFileText,
        description: 'Ukuran file vs limit, risiko konteks agent',
      },
    ],
  },
  {
    label: 'Tools',
    items: [
      {
        to: '/dev/tools',
        label: 'Tools & MCP',
        icon: FiTool,
        description: 'Akses agent, status proses, reset cache',
      },
      {
        to: '/dev/ai',
        label: 'AI Providers',
        icon: FiCpu,
        description: 'Penyedia, model, dan key AI per fitur',
      },
      {
        to: '/dev/ai-usage',
        label: 'Pemakaian AI',
        icon: FiBarChart2,
        description: 'Token, biaya, dan batas pemakaian AI',
      },
      {
        to: '/dev/changelog',
        label: 'Changelog',
        icon: FiTag,
        description: 'Riwayat perubahan per versi',
      },
    ],
  },
  {
    label: 'Konfigurasi',
    items: [
      {
        to: '/dev/settings',
        label: 'Settings',
        icon: FiSettings,
        description: 'Autentikasi, rate limit, runtime',
      },
    ],
  },
];
// "Area lain" lists the three areas minus the one open here (Super-admin), always in the same
// order: App, Admin, Super-admin. The approval queue is no longer a deep link from here — its
// badge stays on the Admin area's Pengguna menu — and account settings sit in the avatar menu.
export const OTHER: NavItem[] = [
  { to: '/app', label: 'App', icon: FiLayers },
  { to: '/dashboard', label: 'Admin', icon: FiHome },
];

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requireRole(request, ROLES.SUPER_ADMIN);
  // Sidebar counters — cached briefly server-side, every source fails soft.
  const navBadges = await devSidebarBadges();
  return {
    ...auth,
    collapsed: getSidebarCollapsed(request),
    navBadges,
    proxyHealth: proxyHealth(request.headers),
    ...(await frameInfo()),
  };
}

// TODO(i18n): pinned to Indonesian because this area is not translated yet; a half-English shell would mix languages. /dev stays Indonesian by owner decision, so this wrapper stays (HUTANG.md H-K1).
function Frame({
  data,
  children,
}: {
  data: Route.ComponentProps['loaderData'];
  children: React.ReactNode;
}) {
  return (
    <LocaleProvider locale="id">
      <AppFrame
        navItems={NAV}
        secondaryNav={OTHER}
        navBadges={data.navBadges}
        consoleLabel="Dev Console"
        env={data.env}
        branding={data.branding}
        maintenance={data.maintenance}
        announcement={data.announcement}
        version={data.version}
        role={data.role}
        user={data.user}
        badgeColor="grape"
        initialCollapsed={data.collapsed}
      >
        {children}
      </AppFrame>
    </LocaleProvider>
  );
}

export default function SuperLayout({ loaderData }: Route.ComponentProps) {
  const ctx: AppContext = { user: loaderData.user, role: loaderData.role };
  return (
    <Frame data={loaderData}>
      {loaderData.proxyHealth && <ProxySetupBanner health={loaderData.proxyHealth} />}
      <Outlet context={ctx} />
    </Frame>
  );
}

/** A failing console page keeps the sidebar; the panel explains and offers a way out. */
export function ErrorBoundary({ error, loaderData }: Route.ErrorBoundaryProps) {
  return (
    <AreaErrorBoundary error={error} homePath="/dev" homeLabel="Ke overview">
      {loaderData ? (node) => <Frame data={loaderData}>{node}</Frame> : undefined}
    </AreaErrorBoundary>
  );
}
