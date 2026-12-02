/**
 * Print CSS of the minutes page: A4 with margins, the reviewer footer and "Halaman N dari M" in the
 * page margin boxes (browsers without margin boxes still print the footer block at the end), no
 * breaks inside a row or right after a heading, and the light palette on screen and paper alike.
 */
import { LIGHT } from '~/lib/theme-tokens';

/** Root class of the printed sheet. */
export const MINUTES_CLASS = 'mk-minutes';
/** The page around the sheet; its on-screen padding is dropped on paper. */
export const PAGE_CLASS = 'mk-minutes-page';
/** Elements with this class show on screen only (the toolbar). */
export const SCREEN_ONLY_CLASS = 'mk-print-hide';
/** Each appendix starts on a new page. */
export const APPENDIX_CLASS = 'mk-minutes-appendix';

/**
 * A CSS string literal. Every control character (form feed and line breaks included), `<`, `>`,
 * `\` and `"` become hex escapes, so a name cannot end the string, the rule or the `<style>`.
 */
export function cssString(text: string): string {
  const escaped = text.replace(
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what is escaped
    /[\x00-\x1f\x7f<>\\"]/g,
    (c) => `\\${c.charCodeAt(0).toString(16)} `,
  );
  return `"${escaped}"`;
}

/** The stylesheet; `footer` and `pageOf` are user-language text, escaped here. */
export function minutesPrintCss(footer: string, pageOf: { page: string; of: string }): string {
  const C = `.${MINUTES_CLASS}`;
  return `
@page {
  size: A4;
  margin: 18mm 16mm 20mm;
  @bottom-left { content: ${cssString(footer)}; font-size: 8pt; color: ${LIGHT.muted}; }
  @bottom-right {
    content: ${cssString(pageOf.page)} counter(page) ${cssString(pageOf.of)} counter(pages);
    font-size: 8pt; color: ${LIGHT.muted};
  }
}
${C} {
  --mantine-color-text: ${LIGHT.text};
  --mantine-color-dimmed: ${LIGHT.muted};
  --mantine-color-body: ${LIGHT.surface};
  color: ${LIGHT.text};
  background: ${LIGHT.surface};
  border: 1px solid ${LIGHT.line};
  border-radius: 12px;
  max-width: 210mm;
  margin: 0 auto;
}
${C} table { --table-border-color: ${LIGHT.line} !important; }
${C} h1, ${C} h2, ${C} h3 { break-after: avoid; page-break-after: avoid; }
${C} tr, ${C} li, ${C} figure, ${C} dl > div { break-inside: avoid; page-break-inside: avoid; }
${C} .mk-minutes-pre { white-space: pre-wrap; overflow-wrap: anywhere; }
${C} figure { margin: 0; }
${C} img { max-height: 120mm; object-fit: contain; }
@media print {
  .${SCREEN_ONLY_CLASS} { display: none !important; }
  html, body { background: ${LIGHT.surface} !important; }
  .${PAGE_CLASS} { padding: 0 !important; }
  ${C} { border: 0; border-radius: 0; max-width: none; padding: 0 !important; }
  ${C} .mk-minutes-scroll { overflow: visible !important; }
  ${C} .${APPENDIX_CLASS} { break-before: page; page-break-before: always; }
}
`;
}
