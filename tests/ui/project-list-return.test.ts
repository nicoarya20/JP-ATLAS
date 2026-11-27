/** PD-04: "Kembali ke daftar proyek" leads back to the list with the filters and view it was left with. */
import { afterEach, describe, expect, it } from 'bun:test';
import {
  PROJECT_LIST_PATH,
  projectListHref,
  rememberProjectList,
} from '../../app/components/projects/list-return';

const g = globalThis as { window?: unknown };
const original = g.window;
afterEach(() => {
  g.window = original;
});

/** A tab's `sessionStorage`, or one that refuses every call like a private window. */
function fakeWindow(refuse = false) {
  const data = new Map<string, string>();
  const fail = () => {
    throw new Error('SecurityError'); // test-only
  };
  const sessionStorage = {
    getItem: (k: string) => (refuse ? fail() : (data.get(k) ?? null)),
    setItem: (k: string, v: string) => (refuse ? fail() : void data.set(k, v)),
  };
  g.window = { sessionStorage };
  return data;
}

describe('projectListHref', () => {
  it('keeps the stored list query', () => {
    expect(projectListHref('?lingkup=semua&tampilan=gantt&status=berjalan')).toBe(
      '/app/projects?lingkup=semua&tampilan=gantt&status=berjalan',
    );
  });

  it.each([[null], [''], ['?'], ['lingkup=semua'], ['//evil.example'], ['?a=1#x'], ['?a b']])(
    'falls back to the plain list for %p',
    (stored) => {
      expect(projectListHref(stored)).toBe(PROJECT_LIST_PATH);
    },
  );
});

describe('rememberProjectList', () => {
  it('stores the list query for the back link', () => {
    const data = fakeWindow();
    rememberProjectList('?tampilan=grid');
    expect([...data.values()]).toEqual(['?tampilan=grid']);
  });

  it('does not throw when storage is refused', () => {
    fakeWindow(true);
    expect(() => rememberProjectList('?tampilan=grid')).not.toThrow();
  });
});
