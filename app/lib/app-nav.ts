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
import { PROJECT_FILTER_PARAMS } from './projects-filters';
import { TASK_FILTER_PARAMS } from './tasks-filters';

// Order is the sidebar order; the labels head each group like the reference layout ("Menu", "Umum"). Projects, tasks and the rest
// keep their sub-pages highlighted via matchPrefix; Home stays exact so it is not lit on every /app/* page.
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Menu',
    items: [
      {
        to: '/app',
        label: 'Beranda',
        icon: FiHome,
        description: 'Ringkasan pekerjaan Anda hari ini.',
      },
      {
        to: '/app/inbox',
        label: 'Kotak masuk',
        icon: FiBell,
        matchPrefix: true,
        description: 'Pemberitahuan dan permintaan untuk Anda.',
      },
      {
        to: '/app/projects',
        label: 'Proyek',
        icon: FiFolder,
        matchPrefix: true,
        description: 'Daftar proyek yang Anda ikuti.',
      },
      {
        to: '/app/tasks',
        label: 'Tugas',
        icon: FiCheckSquare,
        matchPrefix: true,
        description: 'Daftar tugas yang perlu dikerjakan.',
      },
      {
        to: '/app/events',
        label: 'Acara',
        icon: FiCalendar,
        matchPrefix: true,
        description: 'Jadwal rapat dan acara tim.',
      },
      {
        to: '/app/team',
        label: 'Tim',
        icon: FiUsers,
        matchPrefix: true,
        description: 'Anggota tim dan beban kerjanya.',
      },
    ],
  },
  {
    label: 'Umum',
    items: [
      {
        to: '/app/trash',
        label: 'Sampah',
        icon: FiTrash2,
        description: 'Proyek yang dihapus dan masih bisa dipulihkan.',
      },
      {
        to: '/app/settings',
        label: 'Pengaturan',
        icon: FiSettings,
        description: 'Atur profil dan tampilan akun Anda.',
      },
    ],
  },
];

/** Lists the top-bar search can carry a term into; each filters itself from that URL parameter. */
export const SEARCH_SCOPES: SearchScope[] = [
  { label: 'Proyek', path: '/app/projects', param: PROJECT_FILTER_PARAMS.q },
  { label: 'Tugas', path: '/app/tasks', param: TASK_FILTER_PARAMS.q },
];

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
