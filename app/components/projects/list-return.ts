/**
 * "Kembali ke daftar proyek" returns to the list as it was left: the list stores its query string in
 * `sessionStorage` (per tab, gone with the tab) and the back links read it (PD-04). Without storage
 * (private mode, blocked site data) the links fall back to the plain list.
 */
import { useEffect, useState } from 'react';

export const PROJECT_LIST_PATH = '/app/projects';
const STORAGE_KEY = 'simple-pm:project-list-search';

/** Only a plain query string of the list is accepted, so a stored value can never lead elsewhere. */
export function projectListHref(search: string | null): string {
  if (!search || !search.startsWith('?') || search.length < 2 || /[#\s]/.test(search)) {
    return PROJECT_LIST_PATH;
  }
  return `${PROJECT_LIST_PATH}${search}`;
}

/** Remembers the list's current `location.search` ('' = the plain list). */
export function rememberProjectList(search: string): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, search);
  } catch {
    // Storage refused (private mode, quota): the back link then leads to the plain list, by design.
    return;
  }
}

function storedSearch(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    // Same fallback as above: no stored query means the plain list.
    return null;
  }
}

/** The back link's address; the server render and the first client render agree on the plain list. */
export function useProjectListHref(): string {
  const [href, setHref] = useState(PROJECT_LIST_PATH);
  useEffect(() => setHref(projectListHref(storedSearch())), []);
  return href;
}
