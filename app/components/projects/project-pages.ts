/** Joining the pages of the project list that "Tampilkan lebih banyak" loaded one after another. */

/**
 * Items of every loaded page, each project once and in first-seen order. The list pages by keyset
 * (H-I4), so a row no longer comes back on the next page; the guard stays because a project can still
 * appear twice when react-query refetches the pages one after another while someone edits it, and
 * React must never get two rows with the same key.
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
