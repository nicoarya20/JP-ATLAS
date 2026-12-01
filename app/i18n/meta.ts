/** `meta()` cannot call hooks: this reads the language the root loader resolved from the route matches. */
import { NAMESPACES, type NamespaceMessages, type NamespaceName } from './registry';
import { DEFAULT_LOCALE, isLocale, type Locale } from './types';

type MatchLike = { id: string; loaderData?: unknown } | undefined;

/** The root loader's language, or Indonesian when it is missing (loader failed, error boundary). */
export function localeFromMatches(matches: readonly MatchLike[]): Locale {
  const root = matches.find((m) => m?.id === 'root')?.loaderData as
    | { locale?: unknown }
    | undefined;
  return isLocale(root?.locale) ? root.locale : DEFAULT_LOCALE;
}

/** A namespace's dictionary in the language of this request, for use inside `meta()`. */
export function metaMessages<N extends NamespaceName>(
  ns: N,
  matches: readonly MatchLike[],
): NamespaceMessages<N> {
  return NAMESPACES[ns][localeFromMatches(matches)] as NamespaceMessages<N>;
}
