/**
 * Interactive render under the app's real providers: Mantine (project theme), modals, dates and a memory
 * router. DOM test files import Testing Library from here, never from '@testing-library/react' directly:
 * Bun links CommonJS packages (react-dom/client) before any ES module body runs, so a static import would
 * load React's DOM renderer before `dom-env` has installed `window`, and React would ignore input events.
 */

import { afterAll, afterEach, beforeAll } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { ModalsProvider } from '@mantine/modals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { DATES_LOCALE, FIRST_DAY_OF_WEEK } from '../../app/lib/date-config';
import { buildTheme } from '../../app/lib/theme';
import { registerDom, unregisterDom } from './dom-env';

registerDom();
// Loaded only now, with `window` in place (see the header).
const rtl = await import('@testing-library/react');
export const { act, fireEvent, within } = rtl;

const CLOCK = { now: Date.parse('2026-10-07T03:00:00.000Z'), timeZone: 'UTC' }; // test-only

/** Long enough for React's scheduler (setImmediate) to drain after the last cleanup. */
const SETTLE_MS = 20;

/** Call once at the top of each DOM test file: a DOM for this file, a clean body per test, none after. */
export function setupDomFile() {
  beforeAll(registerDom);
  afterEach(async () => {
    // Updates a test left in flight (Mantine timers, effects) land inside act() before the unmount.
    await settle();
    rtl.cleanup();
  });
  afterAll(async () => {
    // React runs passive effects on a scheduler tick after the last unmount; let it read `window` first.
    await Bun.sleep(SETTLE_MS);
    await unregisterDom();
  });
}

/**
 * Lets the async work an event started (Mantine's floating-ui positioning, React effects) finish inside
 * act(), so its state updates land before the assertion instead of warning "not wrapped in act(...)".
 */
export async function settle() {
  await rtl.act(() => Bun.sleep(SETTLE_MS));
}

/**
 * `env="test"` does not reach the modal's scroll lock, which still waits 200 ms on a timer after mount and
 * would update state outside act(); a zero duration settles it synchronously.
 */
const NO_MODAL_TRANSITION = { transitionProps: { duration: 0 } };

type Options = {
  path?: string;
  scale?: number;
  /** Extra loader data of the test route (e.g. a page loader's `today`), read by `useLoaderData()`. */
  loaderData?: Record<string, unknown>;
};

/**
 * Renders `node` at `path` and returns Testing Library queries bound to `document.body` (modals render
 * there too) plus the router, so a test can assert where a click navigated. Mantine runs with
 * `env="test"`: no transitions and no portals, so dropdowns and dialogs appear synchronously.
 */
export async function renderDom(
  node: ReactNode,
  { path = '/', scale = 1, loaderData }: Options = {},
) {
  const router = createMemoryRouter([{ id: 'root', path: '*', element: node }], {
    initialEntries: [path],
    hydrationData: { loaderData: { root: { clock: CLOCK, ...loaderData } } },
  });
  const result = rtl.render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider theme={buildTheme(scale)} env="test">
        <DatesProvider settings={{ locale: DATES_LOCALE, firstDayOfWeek: FIRST_DAY_OF_WEEK }}>
          <ModalsProvider modalProps={NO_MODAL_TRANSITION}>
            <RouterProvider router={router} />
          </ModalsProvider>
        </DatesProvider>
      </MantineProvider>
    </QueryClientProvider>,
  );
  await settle();
  return { ...result, router, screen: within(document.body) };
}
