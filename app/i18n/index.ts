/** Public surface of the in-house i18n: import from `~/i18n`, never from a single dictionary file. */
export { getActiveLocale } from './active';
export { errorText } from './error-text';
export { dayjsLocale, localeTag, longDayText, plural } from './format';
export { GLOSSARY, type GlossaryEntry } from './glossary';
export { LocaleProvider, useLocale, useT } from './locale.context';
export { localeFromMatches, metaMessages } from './meta';
export { NAMESPACES, type NamespaceMessages, type NamespaceName } from './registry';
export { DEFAULT_LOCALE, isLocale, LOCALES, type Locale, type Messages } from './types';
