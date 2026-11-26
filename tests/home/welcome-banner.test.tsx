/** Beranda's welcome banner: server greeting line, one h1, decoration hidden from assistive tech. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { WELCOME_COPY, WelcomeBanner } from '../../app/components/home/WelcomeBanner';

const html = renderToStaticMarkup(
  <MantineProvider>
    <WelcomeBanner dateLabel="Kamis, 8 Oktober 2026" greeting="pagi" name="Nico" />
  </MantineProvider>,
);

describe('WelcomeBanner', () => {
  it('greets with the server date and time of day, then the page title', () => {
    expect(html).toContain('Kamis, 8 Oktober 2026 · Selamat pagi, Nico');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(new RegExp(`<h1[^>]*>${WELCOME_COPY.title}</h1>`));
    expect(html).toContain(WELCOME_COPY.body);
  });

  it('keeps the decorative squares and icon out of the accessibility tree and off phones', () => {
    expect(html).toContain('<div class="mantine-visible-from-sm" aria-hidden="true">');
  });
});
