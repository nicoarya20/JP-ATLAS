/** Sentences of "Latest Activity": who did what to which task, in plain words of the reader's language; pure. */
import { tServer } from '../i18n/translate';
import { DEFAULT_LOCALE, type Locale } from '../locale';

/** One sentence for a task activity row (or `comment`); an unknown action still reads safely. */
export function activitySentence(
  action: string,
  who: string,
  title: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const { sentences, activityFallback } = tServer(locale, 'home').server;
  const known = sentences as Readonly<Record<string, (who: string, title: string) => string>>;
  const make = Object.hasOwn(known, action) ? known[action] : undefined;
  return (make ?? activityFallback)(who, title);
}

/**
 * The name shown for the one who acted: "Anda" for me, the current display name for a live account,
 * the name kept at the time when the lookup came back empty, "Mantan anggota" once the account is gone.
 */
export function whoLabel(
  viewerId: string,
  actorId: string | null,
  currentName: string | null,
  keptName: string | null,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const names = tServer(locale, 'home').server.names;
  if (actorId === null) return names.former;
  if (actorId === viewerId) return names.me;
  return currentName ?? keptName ?? names.someone;
}
