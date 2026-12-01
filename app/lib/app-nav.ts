/** The /app area's sidebar groups, cross-area links and top-bar search lists (read by its layout and tests). */
import type { AppCaps } from '@server/access/capabilities';
import {
  FiBell,
  FiCalendar,
  FiCheckSquare,
  FiFolder,
  FiGrid,
  FiHome,
  FiSettings,
  FiTrash2,
  FiUsers,
} from 'react-icons/fi';
import type { SearchScope } from '~/components/frame/global-search';
import type { NavGroup, NavItem } from '~/components/frame/nav';
import type { NamespaceMessages } from '~/i18n';
import { shellId } from '~/i18n/shell.id';
import { PROJECT_FILTER_PARAMS } from './projects-filters';
import { TASK_FILTER_PARAMS } from './tasks-filters';

type ShellMessages = NamespaceMessages<'shell'>;

// Order is the sidebar order; the labels head each group like the reference layout ("Menu", "Umum"). Projects, tasks and the rest
// keep their sub-pages highlighted via matchPrefix; Home stays exact so it is not lit on every /app/* page.
export function navGroups(t: ShellMessages): NavGroup[] {
  const { nav } = t;
  return [
    {
      label: nav.groupMenu,
      items: [
        { to: '/app', icon: FiHome, ...nav.home },
        { to: '/app/inbox', icon: FiBell, matchPrefix: true, ...nav.inbox },
        { to: '/app/projects', icon: FiFolder, matchPrefix: true, ...nav.projects },
        { to: '/app/tasks', icon: FiCheckSquare, matchPrefix: true, ...nav.tasks },
        { to: '/app/events', icon: FiCalendar, matchPrefix: true, ...nav.events },
        { to: '/app/team', icon: FiUsers, matchPrefix: true, ...nav.team },
      ],
    },
    {
      label: nav.groupGeneral,
      items: [
        { to: '/app/trash', icon: FiTrash2, ...nav.trash },
        { to: '/app/settings', icon: FiSettings, ...nav.settings },
      ],
    },
  ];
}

/** Indonesian groups, for tests and code that has no language context. */
export const NAV_GROUPS: NavGroup[] = navGroups(shellId);

/** Lists the top-bar search can carry a term into; each filters itself from that URL parameter. */
export function searchScopes(t: ShellMessages): SearchScope[] {
  return [
    { label: t.search.scopeProjects, path: '/app/projects', param: PROJECT_FILTER_PARAMS.q },
    { label: t.search.scopeTasks, path: '/app/tasks', param: TASK_FILTER_PARAMS.q },
  ];
}

export const SEARCH_SCOPES: SearchScope[] = searchScopes(shellId);

/** Flat view of NAV_GROUPS, for tests and anything that only needs the links. */
export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/**
 * "Area lain": the three areas minus the one open here (App), always in the order App, Admin,
 * Super-admin. Which entries appear comes from the server's capability map, never from a role
 * comparison in the UI (X3 M29). Account settings belong to the person, not an area, so they sit
 * in the avatar menu (UserMenu).
 */
export function secondaryNav(caps: AppCaps): NavItem[] {
  return [
    ...(caps.dashboard ? [{ to: '/dashboard', label: 'Admin', icon: FiHome }] : []),
    ...(caps.dev ? [{ to: '/dev', label: 'Super-admin', icon: FiGrid }] : []),
  ];
}
