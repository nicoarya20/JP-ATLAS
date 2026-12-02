/** Language context: `LocaleProvider` is mounted once in app/root.tsx; `useT(ns)` hands a component its dictionary. */
import { createContext, type ReactNode, useContext } from 'react';
import { setActiveLocale } from './active';
import { NAMESPACES, type NamespaceMessages, type NamespaceName } from './registry';
import { DEFAULT_LOCALE, type Locale } from './types';

// Default Indonesian: components rendered without a provider (tests, isolated stories) keep the source copy.
const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  setActiveLocale(locale);
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

/** The language the page is rendered in. */
export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** The dictionary of one namespace in the current language. */
export function useT<N extends NamespaceName>(ns: N): NamespaceMessages<N> {
  return NAMESPACES[ns][useContext(LocaleContext)] as NamespaceMessages<N>;
}
