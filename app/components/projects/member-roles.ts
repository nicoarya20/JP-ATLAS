/** Role choices and role hints of the project member screens, built from the dictionary of the page language. */
import { PROJECT_MEMBER_ROLES, type ProjectMemberRole } from '@server/pm/enums';

/** Plain-language note under a role, when it needs one (R10 F7): only the viewer has one. */
export function roleHints(viewerHint: string): Record<ProjectMemberRole, string | null> {
  return { manager: null, member: null, viewer: viewerHint };
}

/** Select options for a role picker; `hints` appends the note in brackets after the role. */
export function memberRoleOptions(
  labels: Record<ProjectMemberRole, string>,
  hints?: Record<ProjectMemberRole, string | null>,
) {
  return PROJECT_MEMBER_ROLES.map((r) => {
    const hint = hints?.[r];
    return { value: r, label: hint ? `${labels[r]} (${hint})` : labels[r] };
  });
}

type ReleaseCopy = { unknown: string; some: (openTasks: number) => string };

/**
 * A T2 dialog body plus the line about open tasks being released (TD-01); `undefined` = the change
 * releases no tasks, `null` = the count could not be loaded, 0 says nothing.
 */
export function withReleaseNote(
  release: ReleaseCopy,
  body: string,
  openTasks: number | null | undefined,
): string {
  if (openTasks === undefined) return body;
  const note =
    openTasks === null ? release.unknown : openTasks === 0 ? '' : release.some(openTasks);
  return [body, note].filter(Boolean).join(' ');
}
