/**
 * Empty project list (P3 §2 ①②): creator without projects, Member without projects, an Admin/PM
 * whose "Proyek saya" is empty while "Semua proyek" may not be, or filters matching nothing.
 */
import { FiCheckCircle, FiFilter, FiFolder, FiUsers } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { useT } from '~/i18n';
import { type ProjectFilters, projectFiltersToParams } from '~/lib/projects-filters';

export type ProjectEmptyKind = 'creator' | 'member' | 'mine' | 'filtered' | 'attention';

/**
 * Filters win over "no data": an empty search must offer to clear it, whoever is looking.
 * `attentionOnly` (just "Perlu perhatian", no search) gets its own good-news message.
 * `mineWithAll`: "Proyek saya" is shown to someone who may read "Semua proyek", so an empty list only
 * means they joined none yet, not that no project exists (PRJ-07).
 */
export function emptyKind(
  filtered: boolean,
  canCreate: boolean,
  attentionOnly = false,
  mineWithAll = false,
): ProjectEmptyKind {
  if (filtered && attentionOnly) return 'attention';
  if (filtered) return 'filtered';
  if (mineWithAll) return 'mine';
  return canCreate ? 'creator' : 'member';
}

/** Address of "Semua proyek" with the same sort and view, from the first page. */
export function allProjectsHref(f: ProjectFilters): string {
  return `/app/projects?${projectFiltersToParams({ ...f, lingkup: 'semua', hal: 1 }).toString()}`;
}

/** Address of the list without search, status or "Perlu perhatian"; the chosen scope, sort and view stay. */
export function clearFiltersHref(f: ProjectFilters): string {
  const qs = projectFiltersToParams({
    ...f,
    q: '',
    status: null,
    perhatian: false,
    hal: 1,
  }).toString();
  return qs ? `/app/projects?${qs}` : '/app/projects';
}

type Props = {
  kind: ProjectEmptyKind;
  /** Where "Buat proyek" leads (creator). */
  createTo: string;
  /** The list address without search or status (filtered). */
  clearTo: string;
  /** "Semua proyek" (mine); without it the message only explains. */
  allTo?: string;
};

export function ProjectEmpty({ kind, createTo, clearTo, allTo }: Props) {
  const { attention: ATTENTION_COPY } = useT('projectParts');
  const { empty: EMPTY_COPY } = useT('projects');
  if (kind === 'attention') {
    return (
      <EmptyState
        icon={FiCheckCircle}
        title={ATTENTION_COPY.emptyTitle}
        description={ATTENTION_COPY.emptyBody}
        action={{ label: EMPTY_COPY.filteredAction, to: clearTo }}
      />
    );
  }
  if (kind === 'filtered') {
    return (
      <EmptyState
        icon={FiFilter}
        title={EMPTY_COPY.filteredTitle}
        description={EMPTY_COPY.filteredBody}
        action={{ label: EMPTY_COPY.filteredAction, to: clearTo }}
      />
    );
  }
  if (kind === 'mine') {
    return (
      <EmptyState
        icon={FiFolder}
        title={EMPTY_COPY.mineTitle}
        description={EMPTY_COPY.mineBody}
        action={allTo ? { label: EMPTY_COPY.mineAction, to: allTo } : undefined}
      />
    );
  }
  if (kind === 'creator') {
    return (
      <EmptyState
        icon={FiFolder}
        title={EMPTY_COPY.creatorTitle}
        description={EMPTY_COPY.creatorBody}
        action={{ label: EMPTY_COPY.creatorAction, to: createTo }}
      />
    );
  }
  // A Member cannot create projects, so there is no button: only who can help (②).
  return (
    <EmptyState icon={FiUsers} title={EMPTY_COPY.memberTitle} description={EMPTY_COPY.memberBody} />
  );
}
