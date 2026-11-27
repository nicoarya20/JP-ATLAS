/** LK-04: a picked member's role row (role box + ✕) must fit a 375 px phone at text size 1.5. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemberPicker } from '../../app/components/projects/MemberPicker';
import { PICKER_COPY } from '../../app/components/projects/projects.copy';

const CREATOR = { id: 'u-1', name: 'Dodi' }; // test-only
const RINA = {
  id: 'u-2',
  name: 'Rina',
  jobTitle: 'Desainer',
  image: null,
  role: 'member',
} as const; // test-only

const html = renderToStaticMarkup(
  <MantineProvider>
    <QueryClientProvider client={new QueryClient()}>
      <MemberPicker value={[RINA]} onChange={() => undefined} creator={CREATOR} />
    </QueryClientProvider>
  </MantineProvider>,
);

/** Inline styles between the role row's start and the role box's input, outermost first. */
function rowStyles(): string[] {
  const at = html.indexOf(`aria-label="${PICKER_COPY.roleOf(RINA.name)}"`);
  expect(at).toBeGreaterThan(-1);
  const row = html.lastIndexOf('--group-wrap:nowrap', at);
  expect(row).toBeGreaterThan(-1);
  return [...html.slice(row - 200, at).matchAll(/style="([^"]*)"/g)].map((m) => m[1] ?? '');
}

describe('MemberPicker role row', () => {
  it('caps the role row at the card width', () => {
    const [row] = rowStyles();
    expect(row).toContain('--group-wrap:nowrap');
    expect(row).toContain('max-width:100%');
    expect(row).toMatch(/min-width:0/);
  });

  it('keeps the 10rem role box but lets it shrink', () => {
    const box = rowStyles()[1] ?? '';
    // A plain `10rem` (not scaled by `--mantine-scale`): 160 px at every text size.
    expect(box).toContain('width:10rem');
    expect(box).toContain('flex:0 1 auto');
    expect(box).toMatch(/min-width:0/);
  });
});
