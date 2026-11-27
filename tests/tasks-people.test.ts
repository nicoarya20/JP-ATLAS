/**
 * Options of the Orang filter (T-06): the search answer replaces the loader's first people while a
 * name is typed, and the chosen person always stays so the filter never looks empty while active.
 */
import { describe, expect, it } from 'bun:test';
import { personOptions } from '../app/lib/tasks-people';

const DODI = { value: 'u-2', label: 'Dodi' }; // test-only
const RINA = { value: 'u-3', label: 'Rina' }; // test-only

describe('personOptions', () => {
  it('shows the loader people while nothing is typed', () => {
    expect(personOptions([DODI, RINA], null, null)).toEqual([DODI, RINA]);
  });

  it('shows the server answer while a name is typed', () => {
    expect(personOptions([DODI], [{ id: 'u-9', name: 'Yanto' }], null)).toEqual([
      { value: 'u-9', label: 'Yanto' },
    ]);
  });

  it('keeps the chosen person when the list or the answer leaves them out', () => {
    expect(personOptions([DODI], null, RINA)).toEqual([DODI, RINA]);
    expect(personOptions([DODI], [], RINA)).toEqual([RINA]);
  });

  it('does not list the chosen person twice', () => {
    expect(personOptions([DODI, RINA], null, RINA)).toEqual([DODI, RINA]);
  });
});
