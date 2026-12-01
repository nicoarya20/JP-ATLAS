/** Shared i18n types: the Indonesian dictionary is the source, English must have the same shape. */
export { DEFAULT_LOCALE, isLocale, LOCALES, type Locale } from '@server/locale';

/**
 * The shape an English dictionary must match: same keys, strings stay strings, functions keep their
 * parameter list. `<ns>.en.ts` ends with `satisfies Messages<typeof id>` so drift fails typecheck.
 */
export type Messages<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => string
    ? (...args: A) => string
    : T[K] extends string
      ? string
      : Messages<T[K]>;
};
