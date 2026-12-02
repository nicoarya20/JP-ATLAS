/** Indonesian source of the Beranda widget copy (the `home` dictionary) and where each widget leads. */
import { homeId } from '~/i18n/home.id';

/** The Indonesian dictionary of the Beranda; components read the language-aware one through `useT('home')`. */
export const HOME_COPY = homeId;

/** Where each widget leads; the pages are built by their own menus. */
export const HOME_LINKS = {
  tasks: '/app/tasks',
  doneTasks: '/app/tasks?lingkup=semua&status=selesai',
  projects: '/app/projects',
  events: '/app/events',
} as const;
