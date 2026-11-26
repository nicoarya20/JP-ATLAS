import { appCaps } from '@server/access/capabilities';
import { canCreateProject } from '@server/access/project.policy';
import { frameInfo } from '@server/app-info';
import { requireUser } from '@server/guard';
import { bellCounts } from '@server/notification/notification.bell';
import { toPrincipal } from '@server/project/membership.query';
import { getSidebarCollapsed } from '@server/sidebar';
import { Outlet } from 'react-router';
import { AppFrame } from '~/components/AppFrame';
import { AreaErrorBoundary } from '~/components/errors/AreaErrorBoundary';
import { GlobalSearch } from '~/components/frame/GlobalSearch';
import { QuickCreateMenu } from '~/components/frame/QuickCreateMenu';
import { BELL_COPY } from '~/components/inbox/inbox.copy';
import { NotificationBell } from '~/components/inbox/NotificationBell';
import type { AppContext } from '~/lib/app-context';
import { NAV_GROUPS, SEARCH_SCOPES, secondaryNav } from '~/lib/app-nav';
import { INBOX_PATH } from '~/lib/inbox-api';
import { useInboxCounts } from '~/lib/use-inbox';
import type { Route } from './+types/layout';

export function meta(_: Route.MetaArgs) {
  return [{ title: 'Simple PM' }];
}

export { NAV, NAV_GROUPS, SEARCH_SCOPES, secondaryNav } from '~/lib/app-nav';

const BADGE_COLOR: Record<string, string> = {
  member: 'gray',
  project_manager: 'teal',
  admin: 'blue',
  'super-admin': 'grape',
};

export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requireUser(request);
  // Cross-area links come from the server's capability map, so the UI never compares a role (X3 M29).
  const caps = appCaps({
    id: auth.user.id,
    appRole: auth.role,
    impersonating: Boolean(auth.impersonatedBy),
  });
  const loadedAt = Date.now();
  const [counts, info] = await Promise.all([bellCounts(toPrincipal(auth)), frameInfo()]);
  return {
    ...auth,
    caps,
    // The "+ Tambah" menu offers a new project only when the server's policy allows it.
    canCreateProject: canCreateProject(toPrincipal(auth)).ok,
    collapsed: getSidebarCollapsed(request),
    inbox: { counts, loadedAt },
    ...info,
  };
}

function Frame({
  data,
  children,
}: {
  data: Route.ComponentProps['loaderData'];
  children: React.ReactNode;
}) {
  // The loader's numbers are the first render; the hook then polls, so bell and badge never disagree.
  const open = useInboxCounts(data.inbox).data?.action ?? 0;
  return (
    <AppFrame
      navItems={NAV_GROUPS}
      navBadges={{
        [INBOX_PATH]: {
          value: open,
          color: 'red',
          tone: 'alert',
          tooltip: BELL_COPY.badgeTooltip(open),
        },
      }}
      bell={<NotificationBell count={open} />}
      search={<GlobalSearch nav={NAV_GROUPS} scopes={SEARCH_SCOPES} />}
      actions={<QuickCreateMenu canCreateProject={data.canCreateProject} />}
      secondaryNav={secondaryNav(data.caps)}
      role={data.role}
      user={data.user}
      badgeColor={BADGE_COLOR[data.role] ?? 'gray'}
      env={data.env}
      branding={data.branding}
      maintenance={data.maintenance}
      announcement={data.announcement}
      version={data.version}
      initialCollapsed={data.collapsed}
    >
      {children}
    </AppFrame>
  );
}

export default function AppLayout({ loaderData }: Route.ComponentProps) {
  const ctx: AppContext = { user: loaderData.user, role: loaderData.role };
  return (
    <Frame data={loaderData}>
      <Outlet context={ctx} />
    </Frame>
  );
}

export function ErrorBoundary({ error, loaderData }: Route.ErrorBoundaryProps) {
  return (
    <AreaErrorBoundary error={error} homePath="/app" homeLabel="Ke app">
      {loaderData ? (node) => <Frame data={loaderData}>{node}</Frame> : undefined}
    </AreaErrorBoundary>
  );
}
