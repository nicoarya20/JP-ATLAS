/** English copy for the app shell; must mirror shell.id.ts key for key. */
import type { shellId } from './shell.id';
import type { Messages } from './types';

export const shellEn = {
  nav: {
    groupMenu: 'Menu',
    groupGeneral: 'General',
    home: { label: 'Home', description: 'Your work at a glance today.' },
    inbox: { label: 'Inbox', description: 'Notifications and requests for you.' },
    projects: { label: 'Projects', description: 'The projects you follow.' },
    tasks: { label: 'Tasks', description: 'Tasks that need your attention.' },
    events: { label: 'Events', description: 'Meetings and team events.' },
    team: { label: 'Team', description: 'Team members and their workload.' },
    trash: { label: 'Trash', description: 'Deleted projects you can still restore.' },
    settings: { label: 'Settings', description: 'Manage your profile and display.' },
    mainNavigation: 'Main navigation',
    otherAreas: 'Other areas',
  },
  search: {
    label: 'Search pages, projects, or tasks',
    placeholder: 'Search projects, tasks, or pages…',
    groupSearch: 'Search',
    groupPages: 'Pages',
    searchIn: (term: string, where: string) => `Search “${term}” in ${where}`,
    shortcutHint: 'Press / to search',
    scopeProjects: 'Projects',
    scopeTasks: 'Tasks',
  },
  quickCreate: {
    button: 'Add',
    task: 'New task',
    event: 'New event',
    project: 'New project',
  },
  assistant: { title: 'Assistant', open: 'Open Assistant' },
  frame: {
    topbar: 'Top bar',
    openNavigation: 'Open navigation',
    expandSidebar: 'Expand sidebar',
    collapseSidebar: 'Collapse sidebar',
    brandHome: 'Home',
    stopImpersonating: 'Stop impersonating',
    closeAnnouncement: 'Dismiss announcement',
    roleMember: 'Member',
  },
  userMenu: {
    accountSettings: 'Account settings',
    accountMenu: 'Account menu',
    accounts: 'Accounts',
    addAccount: 'Add another account',
    signOut: 'Sign out',
    cancel: 'Cancel',
  },
  theme: {
    toLight: 'Switch to light mode',
    toDark: 'Switch to dark mode',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
  },
  routeLoading: 'Loading',
} satisfies Messages<typeof shellId>;
