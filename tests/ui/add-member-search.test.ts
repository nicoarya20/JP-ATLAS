/** PRJ-11: picking a person must not turn the picked label into the next search, or the pick drops out of the list. */
import { describe, expect, it } from 'bun:test';
import { searchAfter } from '../../app/components/projects/AddMemberModal';

describe('searchAfter', () => {
  it('searches for what the user types', () => {
    expect(searchAfter('Ri', null, '')).toBe('Ri');
    expect(searchAfter('Rina', null, 'Ri')).toBe('Rina');
  });

  it('keeps the typed search when the box shows the picked label', () => {
    // Mantine writes "Nama · Jabatan" into the box after a pick; the server matches names only.
    expect(searchAfter('Rina Uji · Desainer', 'Rina Uji · Desainer', 'Ri')).toBe('Ri');
  });

  it('searches again once the user edits the picked label', () => {
    expect(searchAfter('Rina Uji · Desaine', 'Rina Uji · Desainer', 'Ri')).toBe(
      'Rina Uji · Desaine',
    );
    expect(searchAfter('', 'Rina Uji · Desainer', 'Ri')).toBe('');
  });
});
