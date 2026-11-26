/** Desktop shell, Teamify style: header strip (search, "+ Tambah", account) from `sm` only, flat sidebar with the active pill. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import { AppFrame } from '../../app/components/AppFrame';
import { GlobalSearch } from '../../app/components/frame/GlobalSearch';
import { GLOBAL_SEARCH_COPY } from '../../app/components/frame/global-search';
import {
  QUICK_CREATE_COPY,
  QuickCreateMenu,
  quickCreateEntries,
} from '../../app/components/frame/QuickCreateMenu';
import { NAV_GROUPS, SEARCH_SCOPES } from '../../app/lib/app-nav';

const USER = { id: 'u-1', name: 'Dodi', email: 'dodi@example.test', image: null } as never; // test-only
const ACCOUNT = { role: 'member', user: USER, badgeColor: 'gray' } as const;

async function frame(withSearch: boolean, url = 'http://x/app/projects') {
  const handler = createStaticHandler([
    {
      id: 'root',
      path: '*',
      Component: () => (
        <AppFrame
          navItems={NAV_GROUPS}
          search={withSearch ? <GlobalSearch nav={NAV_GROUPS} scopes={SEARCH_SCOPES} /> : undefined}
          actions={withSearch ? <QuickCreateMenu canCreateProject /> : undefined}
          {...ACCOUNT}
        >
          <p>isi halaman</p>
        </AppFrame>
      ),
    },
  ]);
  const context = await handler.query(new Request(url));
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
/** The `<a …>…</a>` of the nav link pointing at `href`. */
const navLink = (html: string, href: string) =>
  new RegExp(`<a[^>]*mantine-NavLink-root[^>]*href="${href}"[^>]*>[\\s\\S]*?</a>`).exec(
    html,
  )?.[0] ?? '';

describe('desktop header strip', () => {
  it('carries the global search and "+ Tambah" when the area passes them, and none otherwise', async () => {
    const withBoth = await frame(true);
    expect(count(withBoth, `aria-label="${GLOBAL_SEARCH_COPY.label}"`)).toBe(1);
    expect(withBoth).toContain(`>${QUICK_CREATE_COPY.button}<`);
    const bare = await frame(false);
    expect(count(bare, `aria-label="${GLOBAL_SEARCH_COPY.label}"`)).toBe(0);
    expect(bare).not.toContain(`>${QUICK_CREATE_COPY.button}<`);
  });

  it('is a header landmark hidden below sm, so the phone layout keeps only its own header', async () => {
    const html = await frame(true);
    expect(html).toMatch(
      /<header[^>]*class="[^"]*mantine-visible-from-sm[^"]*"[^>]*aria-label="Bilah atas"/,
    );
  });

  it('runs edge to edge over the main padding and sticks to the top', async () => {
    const html = await frame(true);
    const bar = /<header[^>]*aria-label="Bilah atas"/.exec(html)?.[0] ?? '';
    expect(bar).toContain('calc(-1 * var(--app-shell-padding))');
    expect(bar).toContain('position:sticky');
  });

  it('puts the account chip in the bar and keeps the drawer copy for phones', async () => {
    const html = await frame(true);
    expect(count(html, 'aria-label="Menu akun"')).toBe(2);
    const drawer = html.indexOf('aria-label="Menu akun"');
    expect(html.lastIndexOf('mantine-hidden-from-sm', drawer)).toBeGreaterThan(-1);
  });
});

describe('sidebar', () => {
  it('labels the two nav groups', async () => {
    const html = await frame(true);
    expect(html).toContain('>Menu</p>');
    expect(html).toContain('>Umum</p>');
  });

  it('draws the active page as a filled pill with the arrow marker, the others plain', async () => {
    const html = await frame(true, 'http://x/app/projects/p-1');
    const active = navLink(html, '/app/projects');
    expect(active).toContain('data-active="true"');
    expect(active).toContain('aria-current="page"');
    expect(active).toContain('mantine-ThemeIcon-root');
    const other = navLink(html, '/app/tasks');
    expect(other).not.toContain('data-active');
    expect(other).not.toContain('mantine-ThemeIcon-root');
  });
});

describe('quickCreateEntries', () => {
  it('offers a new project only when the server policy allows it', () => {
    expect(quickCreateEntries(false).map((e) => e.to)).toEqual([
      '/app/tasks/new',
      '/app/events/new',
    ]);
    expect(quickCreateEntries(true).map((e) => e.to)).toEqual([
      '/app/tasks/new',
      '/app/events/new',
      '/app/projects/new',
    ]);
  });
});
