/** Joining the pages of the project list that "Tampilkan lebih banyak" loaded one after another. */

/**
 * Items of every loaded page, each project once and in first-seen order. The list pages by offset, so
 * a project edited between two requests can move into the next page and come back a second time
 * (PD-03); showing it twice would also give React two rows with the same key.
 */
export function mergeProjectPages<T extends { id: string }>(
  pages: readonly { items: readonly T[] }[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const page of pages) {
    for (const item of page.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}
