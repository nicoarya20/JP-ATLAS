/**
 * The people a story draft proposes as members (QC-06): each starts unticked with the Anggota role,
 * and only the ticked ones join the create body. Pure, so it is tested without rendering.
 */
import type { ProjectDraft, ProjectDraftMemberSuggestion } from '@server/ai/project-draft.types';
import type { ProjectMemberRole } from '@server/pm/enums';
import type { ProjectMemberInput } from '~/lib/projects-api';

export type DraftSuggestion = ProjectDraftMemberSuggestion & {
  picked: boolean;
  role: ProjectMemberRole;
};

/** Default role of a proposed person, the same as the member picker's. */
export const SUGGESTED_ROLE: ProjectMemberRole = 'member';

/** The draft's suggestions as unticked rows; a server from before this field sends none. */
export function suggestionsOf(draft: Pick<ProjectDraft, 'memberSuggestions'>): DraftSuggestion[] {
  return (draft.memberSuggestions ?? []).map((s) => ({
    ...s,
    picked: false,
    role: SUGGESTED_ROLE,
  }));
}

/** Ticks or unticks the suggestion `id`. */
export function pickSuggestion(
  list: readonly DraftSuggestion[],
  id: string,
  picked: boolean,
): DraftSuggestion[] {
  return list.map((s) => (s.id === id ? { ...s, picked } : s));
}

/** Gives the suggestion `id` another role. */
export function setSuggestionRole(
  list: readonly DraftSuggestion[],
  id: string,
  role: ProjectMemberRole,
): DraftSuggestion[] {
  return list.map((s) => (s.id === id ? { ...s, role } : s));
}

/**
 * The form's members plus the ticked suggestions. Someone already picked in the form keeps the form's
 * role (the later, explicit choice); the creator is never added again, they manage the project.
 */
export function mergeMembers(
  formMembers: readonly ProjectMemberInput[],
  list: readonly DraftSuggestion[],
  creatorId: string,
): ProjectMemberInput[] {
  const taken = new Set([creatorId, ...formMembers.map((m) => m.userId)]);
  const extra = list
    .filter((s) => s.picked && !taken.has(s.id))
    .map((s) => ({ userId: s.id, role: s.role }));
  return [...formMembers, ...extra];
}
