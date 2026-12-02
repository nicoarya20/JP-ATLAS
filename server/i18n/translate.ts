/**
 * Server-side translation. The dictionaries are the same pure-TS files the UI uses (`app/i18n`), so one
 * key never has two copies. Pattern for an API handler or service:
 *
 *   .get('/x', async ({ actor, getLocale }) => {
 *     const t = tServer(await getLocale(), 'home');   // typed dictionary, same shape as `useT('home')`
 *     return { title: t.briefingTitle, line: t.overdue(3) };
 *   })
 *
 * `getLocale` comes from `appContext` (profile language, then cookie, then 'id'). A service that has no
 * request takes a `Locale` argument instead and defaults to `DEFAULT_LOCALE`.
 */
import { NAMESPACES, type NamespaceMessages, type NamespaceName } from '../../app/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '../locale';

/** The dictionary of one namespace in `locale`; an unknown locale falls back to Indonesian. */
export function tServer<N extends NamespaceName>(
  locale: Locale | undefined,
  ns: N,
): NamespaceMessages<N> {
  return NAMESPACES[ns][locale ?? DEFAULT_LOCALE] as NamespaceMessages<N>;
}
