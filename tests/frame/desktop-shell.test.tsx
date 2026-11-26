/** Desktop shell: top bar (search, account) shown from `sm` only, card sidebar, labelled nav groups. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import { AppFrame } from '../../app/components/AppFrame';
import { GlobalSearch } from '../../app/components/frame/GlobalSearch';
import { GLOBAL_SEARCH_COPY } from '../../app/components/frame/global-search';
import { NAV_GROUPS, SEARCH_SCOPES } from '../../app/lib/app-nav';

const USER = { id: 'u-1', name: 'Dodi', email: 'dodi@example.test', image: null } as never; // test-only
const ACCOUNT = { role: 'member', user: USER, badgeColor: 'gray' } as const;

async function frame(withSearch: boolean) {
  const handler = createStaticHandler([
    {
      id: 'root',
      path: '/',
      Component: () => (
        <AppFrame
          navItems={NAV_GROUPS}
          search={withSearch ? <GlobalSearch nav={NAV_GROUPS} scopes={SEARCH_SCOPES} /> : undefined}
          {...ACCOUNT}
        >
          <p>isi halaman</p>
        </AppFrame>
      ),
    },
  ]);
  const context = await handler.query(new Request('http://x/'));
  if (context instanceof Response) throw new Error('redirect');
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </MantineProvider>
    </QueryClientProvider>,
  );
}

const count = (html: string, needle: string) => html.split(needle).length - 1;
/** The element that opens with `marker` and the class list right before it. */
const classesBefore = (html: string, marker: string) => {
  const at = html.indexOf(marker);
  const open = html.lastIndexOf('<', at);
  return html.slice(open, at);
};

describe('desktop top bar', () => {
  it('carries the global search when the area passes one, and none otherwise', async () => {
    expect(count(await frame(true), `aria-label="${GLOBAL_SEARCH_COPY.label}"`)).toBe(1);
    expect(count(await frame(false), `aria-label="${GLOBAL_SEARCH_COPY.label}"`)).toBe(0);
  });

  it('is hidden below sm, so the phone layout keeps only its own header', async () => {
    const html = await frame(true);
    const bar = html.indexOf('aria-label="Bilah atas"');
    expect(bar).toBeGreaterThan(-1);
    // The sticky wrapper right before the bar is the one with visibleFrom="sm".
    const wrapper = html.lastIndexOf('mantine-visible-from-sm', bar);
    expect(wrapper).toBeGreaterThan(-1);
    expect(bar - wrapper).toBeLessThan(400);
  });

  it('puts the account chip in the bar and keeps the drawer copy for phones', async () => {
    const html = await frame(true);
    expect(count(html, 'aria-label="Menu akun"')).toBe(2);
    // The drawer's copy sits in a section hidden from sm up.
    const drawer = html.indexOf('aria-label="Menu akun"');
    expect(html.lastIndexOf('mantine-hidden-from-sm', drawer)).toBeGreaterThan(-1);
  });
});

describe('sidebar', () => {
  it('labels the two nav groups like the reference layout', async () => {
    const html = await frame(true);
    expect(html).toContain('>Menu</p>');
    expect(html).toContain('>Umum</p>');
  });

  it('paints the floating card only from sm up (responsive style props)', async () => {
    const html = await frame(true);
    // Mantine emits `@media(min-width: …){.<class>{…}}` for responsive style props.
    const desktopRule = /@media\(min-width: [^)]+\)\{\.[^{]+\{([^}]*)\}/g;
    const rules = [...html.matchAll(desktopRule)].map((m) => m[1]).join('\n');
    expect(rules).toContain('background:var(--jp-canvas)');
    expect(rules).toMatch(/border:[^;]*solid var\(--jp-line\)/);
    expect(classesBefore(html, 'aria-label="Navigasi utama"')).not.toContain('hidden');
  });
});
