/**
 * Pure rules of "Hapus permanen" (QC-12): whether a card offers it, which name must be typed back
 * (T3) and the impact sentence of the dialog. No React, so the wording is tested without rendering.
 */
import type { CapValue } from '@server/access/capabilities';
import { DENY_UI } from '@server/access/decision';
import { DEFAULT_LOCALE, type Locale, NAMESPACES } from '~/i18n';
import type { TrashItem } from '~/lib/trash-api';

/**
 * How the button shows for one `can.purge`: absent = hidden (a non-Admin never sees it, P8 §4),
 * `true` = on, a deny code = greyed out with its reason (an impersonating super-admin).
 */
export function purgeControl(
  cap: CapValue | undefined,
): { show: false } | { show: true; reason: string | null } {
  if (cap === undefined) return { show: false };
  if (cap === true) return { show: true, reason: null };
  const ui = cap in DENY_UI ? DENY_UI[cap as keyof typeof DENY_UI] : null;
  if (!ui || ui.ui === 'hide') return { show: false };
  return { show: true, reason: ui.message };
}

/** The name the user types back: the project name, or the task/event title without its number. */
export function purgeName(item: TrashItem): string {
  return item.kind === 'project' ? item.name : item.title;
}

/** T3: the typed text must be the name exactly; only the surrounding spaces are forgiven. */
export function purgeNameMatches(typed: string, name: string): boolean {
  return typed.trim() === name.trim();
}

/** Title and impact of the dialog for `item`; a project names the tasks and events that go with it. */
export function purgeDialogText(
  item: TrashItem,
  locale: Locale = DEFAULT_LOCALE,
): { title: string; impact: string } {
  const TRASH_PURGE_COPY = NAMESPACES.trash[locale].purge;
  const kind = NAMESPACES.trash[locale].view.kinds[item.kind].toLowerCase();
  const title = TRASH_PURGE_COPY.title(kind, purgeName(item));
  if (item.kind === 'project') {
    return {
      title,
      impact: TRASH_PURGE_COPY.impactProject(item.cascade.tasks, item.cascade.events),
    };
  }
  return {
    title,
    impact: item.kind === 'task' ? TRASH_PURGE_COPY.impactTask : TRASH_PURGE_COPY.impactEvent,
  };
}
