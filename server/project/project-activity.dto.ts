/**
 * Wire shape and sentences of the project activity feed (S5a-03). Pure and browser-safe (no DB
 * import). The sentence is built here, in the request language (Indonesian by default), so the Summary card, the API and a future
 * mobile client all read the same words. An action nobody taught this file about still gets a safe
 * generic sentence: history written by a newer version must never break an older reader.
 */
import { NAMESPACES } from '../../app/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '../locale';
import type { ProjectCondition, ProjectMemberRole, ProjectStatus } from '../pm/enums';

export type ActivityItemDto = {
  id: string;
  /** Which log the row comes from (H-I3): a project change, or a change to one of its tasks. */
  source: 'project' | 'task';
  /** Raw action name such as `deadline.extended`; clients may pick an icon from it. */
  action: string;
  /** Ready-to-show sentence, e.g. "Nico memperpanjang tenggat 15 Okt → 31 Okt". */
  text: string;
  actorId: string | null;
  /** Name as shown; "<name> (akun dihapus)" / "(deleted account)" once the account is gone, null when no name was ever kept. */
  actorName: string | null;
  /** The task a `task` row is about, for a link; null on a `project` row. */
  taskNumber: number | null;
  createdAt: string; // ISO instant
};

export type ActivityRow = {
  id: string;
  action: string;
  payload: unknown;
  actorId: string | null;
  actorName: string | null;
  createdAt: Date;
};

/** The sentence vocabulary of one language: the project dictionaries, the same words the screens use. */
function words(locale: Locale) {
  const common = NAMESPACES.common[locale];
  return {
    t: NAMESPACES.projectParts[locale].activityText,
    status: common.projectStatus as Record<ProjectStatus, string>,
    condition: common.condition as Record<ProjectCondition, string>,
    role: NAMESPACES.projects[locale].memberRole as Record<ProjectMemberRole, string>,
  };
}

/** The actor's name when none was kept, in Indonesian, for callers that do not know the language. */
export const SOMEONE = NAMESPACES.projectParts.id.activityText.someone;

const text = (payload: unknown, key: string): string | undefined => {
  const v =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>)[key] : undefined;
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
};
const pick = <T extends string>(map: Record<T, string>, v: string | undefined) =>
  v && v in map ? map[v as T] : undefined;

/** `2026-10-15` to `15 Okt` / `15 Oct`, with the year only when `withYear` says the two dates differ in year. */
function shortDate(iso: string | undefined, withYear: boolean, locale: Locale): string {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  const month = m ? Number(m[2]) : 0;
  if (!m || month < 1 || month > 12) return iso ?? '?';
  return NAMESPACES.projectParts[locale].activityText.shortDate(
    Number(m[3]),
    month - 1,
    withYear ? (m[1] ?? null) : null,
  );
}

/** Display name of whoever acted; keeps the stored name once the account is deleted. */
export function actorLabel(
  actorId: string | null,
  actorName: string | null,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  if (!actorName) return null;
  return actorId
    ? actorName
    : `${actorName} ${NAMESPACES.projectParts[locale].activityText.deletedSuffix}`;
}

/** Account ids a sentence of this activity names besides the actor; the query resolves them in one lookup. */
export function mentionedUserIds(action: string, payload: unknown): string[] {
  const key = action === 'lead_changed' ? 'to' : action.startsWith('member_') ? 'userId' : null;
  const id = key ? text(payload, key) : undefined;
  return id ? [id] : [];
}

/** `phase.*` and `milestone.*`: the sentence comes from the suffix, the noun from the prefix. */
function describePlan(
  kind: 'phase' | 'milestone',
  op: string,
  payload: unknown,
  locale: Locale,
): string {
  const t = NAMESPACES.projectParts[locale].activityText;
  const name = text(payload, 'name') ?? text(payload, 'title');
  const what = `${t[kind]}${name ? ` ${name}` : ''}`;
  const say = (t.plan as Record<string, (w: string) => string>)[op] ?? t.plan.updated;
  return say(what);
}

/** The part of the sentence after the actor's name. */
function predicate(
  action: string,
  payload: unknown,
  names: ReadonlyMap<string, string>,
  locale: Locale,
): string {
  const { t, status, condition, role: roles } = words(locale);
  const who = (key: string) => names.get(text(payload, key) ?? '') ?? t.someoneElse;
  switch (action) {
    case 'created':
      return t.created;
    case 'updated':
      return t.updated;
    case 'status_changed': {
      const next = pick(status, text(payload, 'to'));
      return next ? t.statusChangedTo(next) : t.statusChanged;
    }
    case 'lead_changed':
      return t.leadChanged(who('to'));
    case 'trashed':
      return t.trashed;
    case 'restored':
      return t.restored;
    case 'member_added': {
      const role = pick(roles, text(payload, 'role'));
      return role ? t.memberAddedAs(who('userId'), role) : t.memberAdded(who('userId'));
    }
    case 'member_role_changed': {
      const role = pick(roles, text(payload, 'to'));
      return role ? t.memberRoleChangedTo(who('userId'), role) : t.memberRoleChanged(who('userId'));
    }
    case 'member_removed':
      return t.memberRemoved(who('userId'));
    case 'deadline.extended': {
      const [from, to] = [text(payload, 'from'), text(payload, 'to')];
      const withYear = from?.slice(0, 4) !== to?.slice(0, 4);
      return t.deadlineExtended(shortDate(from, withYear, locale), shortDate(to, withYear, locale));
    }
    case 'condition.overridden': {
      const level = pick(condition, text(payload, 'condition'));
      return level ? t.conditionOverriddenTo(level) : t.conditionOverridden;
    }
    case 'condition.override_cleared':
      return t.conditionCleared;
    default: {
      const [kind, ...rest] = action.split('.');
      if (kind === 'phase' || kind === 'milestone')
        return describePlan(kind, rest.join('.'), payload, locale);
      return t.changedProject;
    }
  }
}

/** One full sentence; never throws, whatever `action` and `payload` hold. */
export function describeActivity(
  action: string,
  payload: unknown,
  actor: string | null,
  names: ReadonlyMap<string, string> = new Map(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const someone = NAMESPACES.projectParts[locale].activityText.someone;
  return `${actor ?? someone} ${predicate(action, payload, names, locale)}`;
}

export function toActivityItem(
  row: ActivityRow,
  names: ReadonlyMap<string, string>,
  locale: Locale = DEFAULT_LOCALE,
): ActivityItemDto {
  const actorName = actorLabel(row.actorId, row.actorName, locale);
  return {
    id: row.id,
    source: 'project',
    action: row.action,
    text: describeActivity(row.action, row.payload, actorName, names, locale),
    actorId: row.actorId,
    actorName,
    taskNumber: null,
    createdAt: row.createdAt.toISOString(),
  };
}
