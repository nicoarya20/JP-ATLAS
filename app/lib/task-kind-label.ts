/** Display name of a task type: the three types created for every project are shown in the page language. */
import { DEFAULT_TASK_KINDS } from '@server/pm/limits';
import { DEFAULT_LOCALE, type Locale, NAMESPACES, useLocale } from '~/i18n';

type KindRef = { name: string; baseKind: string };

/**
 * Types are stored with Indonesian names (`DEFAULT_TASK_KINDS`). A type whose name and base kind both
 * match a built-in one is shown from the dictionary; anything a user made or renamed stays as written.
 */
export function kindDisplayName(kind: KindRef, locale: Locale = DEFAULT_LOCALE): string {
  const builtIn = DEFAULT_TASK_KINDS.some(
    (d) => d.name === kind.name && d.baseKind === kind.baseKind,
  );
  if (!builtIn) return kind.name;
  const names = NAMESPACES.common[locale].taskKind as Record<string, string>;
  return names[kind.baseKind] ?? kind.name;
}

/** `kindDisplayName` in the language of the page. */
export function useKindName(): (kind: KindRef) => string {
  const locale = useLocale();
  return (kind) => kindDisplayName(kind, locale);
}
