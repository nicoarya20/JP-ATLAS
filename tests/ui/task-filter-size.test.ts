/** QC-01: the Tugas filter controls and checklist box take their size from the Teamify theme, never by hand. */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const FILTER_FILES = [
  'app/components/tasks/TaskFilters.tsx',
  'app/components/tasks/TaskFilterSelects.tsx',
];
const CHECKLIST_FILE = 'app/components/tasks/TaskChecklist.tsx';

/** Every `size=` prop in a file except icon sizes, which follow the text (`1.25em`). */
function controlSizes(file: string): string[] {
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line, i) =>
      [...line.matchAll(/\bsize=(["{][^"}]*["}])/g)]
        .map((m) => m[1])
        .filter((v) => v !== '"1.25em"')
        .map((v) => `${file}:${i + 1}: size=${v}`),
    );
}

describe('Tugas filter sizes (QC-01)', () => {
  it('sets no size on the scope switch, status chips, priority or other filters', () => {
    for (const file of FILTER_FILES) {
      expect(controlSizes(file)).toEqual([]);
    }
  });

  it('leaves the checklist checkbox at the theme size too', () => {
    const source = readFileSync(CHECKLIST_FILE, 'utf8');
    expect(source).toContain('<Checkbox');
    expect(controlSizes(CHECKLIST_FILE).filter((s) => /"(lg|xl)"/.test(s))).toEqual([]);
  });

  it('still finds the controls it guards, so an emptied file cannot pass by accident', () => {
    const filters = readFileSync(FILTER_FILES[0], 'utf8');
    const selects = readFileSync(FILTER_FILES[1], 'utf8');
    expect(filters).toContain('<SegmentedControl');
    expect(filters).toContain('<Chip ');
    expect(selects).toContain('<MultiSelect');
  });
});
