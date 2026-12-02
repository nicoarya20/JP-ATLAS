/** Indonesian copy for the person detail page (`/app/team/:userId`); components read it through `useT('team')`. */
import { DEFAULT_LOCALE, type Locale, NAMESPACES } from '~/i18n';
import { teamId } from '~/i18n/team.id';

/** Same wording as the project and task 404: a hidden person and a missing one look the same (D8). */
export const NOT_FOUND_TEXT = teamId.notFound;

/** The Tim list; also where "Kembali ke Tim" goes when the page was opened directly. */
export const TEAM_LIST_PATH = '/app/team';

export const DETAIL_COPY = teamId.detail;
export const PROFILE_COPY = teamId.profile;
export const PROJECTS_COPY = teamId.projects;
export const TASKS_COPY = teamId.tasks;

/** "3 tugas aktif · 1 terlambat" shown at the right of the Tugas aktif heading. */
export const loadSummary = teamId.loadSummary;

/** Shown when the list is cut at the API's maximum, so a short list is never mistaken for the whole. */
export const tasksCapped = teamId.tasksCapped;

export const alsoElsewhereNote = teamId.alsoElsewhere;

/** Under the name: the role when the two share exactly one project, otherwise how many they share. */
export const subtitleOf = (
  projects: readonly { name: string; role: string }[],
  locale: Locale = DEFAULT_LOCALE,
) => {
  if (projects.length === 0) return NAMESPACES.team[locale].detail.noProjects;
  const [only] = projects;
  return projects.length === 1 && only
    ? `${only.role} · ${only.name}`
    : NAMESPACES.team[locale].sharedProjects(projects.length);
};
