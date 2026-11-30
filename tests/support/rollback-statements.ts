/** Reads a manual rollback script (`server/db/rollback/<tag>.down.sql`) as a list of statements. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROLLBACK_DIR = path.join(import.meta.dir, '../../server/db/rollback');

/** A `;` followed by an even number of `$$`, i.e. one outside a dollar-quoted DO body (0031). */
const OUTSIDE_DOLLAR_QUOTES = /;(?=(?:[^$]*\$\$[^$]*\$\$)*[^$]*$)/;

/** The statements of one rollback script, comment lines dropped, DO blocks kept whole. */
export function downStatements(tag: string): string[] {
  return readFileSync(path.join(ROLLBACK_DIR, `${tag}.down.sql`), 'utf8')
    .split('\n')
    .filter((line) => !line.startsWith('--'))
    .join('\n')
    .split(OUTSIDE_DOLLAR_QUOTES)
    .map((s) => s.trim())
    .filter(Boolean);
}
