/**
 * The recording guards (DOM, memory router + modals): leaving /app and signing out ask "stop and send?"
 * first, a dirty form then still asks its own question, in /app nothing blocks, a page change minimizes
 * the dialog, the tab title carries the recording mark and the tab-close warning is armed.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { act } from 'react';
import type { LeaveGuard } from '../../app/components/recording/record-anywhere.context';
import { useRecordGuards } from '../../app/components/recording/useRecordGuards';
import { getActiveLocale } from '../../app/i18n';
import { setActiveLocale } from '../../app/i18n/active';
import { eventRecordingLiveId as L } from '../../app/i18n/eventRecordingLive.id';
import { DISCARD_LABEL, useUnsavedGuard } from '../../app/lib/use-unsaved-guard';
import { fireEvent, renderDom, settle, setupDomFile, within } from '../support/dom-render';

setupDomFile();

type Props = {
  active?: boolean;
  dirty?: boolean;
  dialogOpen?: boolean;
  finish?: () => Promise<boolean>;
  expand?: () => void;
  minimize?: () => void;
  onGuard?: (g: LeaveGuard) => void;
};

function Harness({
  active = true,
  dirty = false,
  dialogOpen = false,
  finish = async () => true,
  expand = () => undefined,
  minimize = () => undefined,
  onGuard,
}: Props) {
  const guard = useRecordGuards({
    controller: { finishNow: finish } as never,
    active,
    dialogOpen,
    elapsedMs: 0,
    expand,
    minimize,
  });
  onGuard?.(guard);
  useUnsavedGuard(dirty, guard);
  return <p>harness</p>;
}

const go = async (router: { navigate: (to: string) => Promise<void> }, to: string) => {
  await act(async () => {
    await router.navigate(to);
  });
  await settle();
};
const where = (router: { state: { location: { pathname: string } } }) =>
  router.state.location.pathname;
const body = () => within(document.body);
const click = (name: string) => fireEvent.click(body().getByRole('button', { name }));

afterEach(() => {
  document.title = '';
});

// The discard dialog reads the process-wide active locale, which other files may have left on `en`.
const savedLocale = getActiveLocale();
beforeEach(() => setActiveLocale('id'));
afterEach(() => setActiveLocale(savedLocale));

describe('leave guard in navigation', () => {
  test('inside /app nothing blocks', async () => {
    const { router } = await renderDom(<Harness />, { path: '/app/events/1/notes' });
    await go(router, '/app/tasks');
    expect(where(router)).toBe('/app/tasks');
    expect(body().queryByText(L.leave.title)).toBeNull();
  });

  test('without a recording /dashboard is free', async () => {
    const { router } = await renderDom(<Harness active={false} />, { path: '/app' });
    await go(router, '/dashboard');
    expect(where(router)).toBe('/dashboard');
  });

  test('leaving /app asks; keep recording stays on the page', async () => {
    const finish = mock(async () => true);
    const { router } = await renderDom(<Harness finish={finish} />, { path: '/app' });
    await go(router, '/dashboard');
    expect(body().getByText(L.leave.title)).toBeTruthy();
    expect(body().getByText(L.leave.body)).toBeTruthy();
    click(L.leave.cancel);
    await settle();
    expect(where(router)).toBe('/app');
    expect(finish).not.toHaveBeenCalled();
  });

  test('stop and send finishes the session and then leaves', async () => {
    const finish = mock(async () => true);
    const { router } = await renderDom(<Harness finish={finish} />, { path: '/app' });
    await go(router, '/dashboard');
    click(L.leave.confirm);
    await settle();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(where(router)).toBe('/dashboard');
  });

  test('a session that did not finish cleanly stays and reopens the dialog', async () => {
    const expand = mock(() => undefined);
    const { router } = await renderDom(<Harness finish={async () => false} expand={expand} />, {
      path: '/app',
    });
    await go(router, '/dashboard');
    click(L.leave.confirm);
    await settle();
    expect(expand).toHaveBeenCalledTimes(1);
    expect(where(router)).toBe('/app');
  });

  test('a dirty form is asked after the recording question, not before', async () => {
    const { router } = await renderDom(<Harness dirty />, { path: '/app' });
    await go(router, '/dashboard');
    expect(body().getByText(L.leave.title)).toBeTruthy();
    expect(body().queryByText(DISCARD_LABEL)).toBeNull();
    click(L.leave.confirm);
    await settle();
    expect(body().getByText(DISCARD_LABEL)).toBeTruthy();
    expect(where(router)).toBe('/app');
    click(DISCARD_LABEL);
    await settle();
    expect(where(router)).toBe('/dashboard');
  });
});

describe('confirmLeave for sign-out', () => {
  test('uses the sign-out wording and resolves true after a clean finish', async () => {
    let guard: LeaveGuard | undefined;
    await renderDom(<Harness onGuard={(g) => (guard = g)} />, { path: '/app' });
    let result: Promise<boolean> | undefined;
    await act(async () => {
      result = guard?.confirmLeave('signOut');
    });
    expect(body().getByText(L.leave.bodySignOut)).toBeTruthy();
    click(L.leave.confirm);
    expect(await result).toBe(true);
  });

  test('resolves false when the question is declined', async () => {
    let guard: LeaveGuard | undefined;
    await renderDom(<Harness onGuard={(g) => (guard = g)} />, { path: '/app' });
    let result: Promise<boolean> | undefined;
    await act(async () => {
      result = guard?.confirmLeave('signOut');
    });
    click(L.leave.cancel);
    expect(await result).toBe(false);
  });
});

describe('page-level guards', () => {
  test('blocks() is only true outside /app while recording', async () => {
    let guard: LeaveGuard | undefined;
    await renderDom(<Harness onGuard={(g) => (guard = g)} />, { path: '/app' });
    expect(guard?.blocks({ pathname: '/app/tasks' })).toBe(false);
    expect(guard?.blocks({ pathname: '/application' })).toBe(true);
    expect(guard?.blocks({ pathname: '/dev' })).toBe(true);
  });

  test('a page change minimizes the open dialog, the first render does not', async () => {
    const minimize = mock(() => undefined);
    const { router } = await renderDom(<Harness dialogOpen minimize={minimize} />, {
      path: '/app/events/1/notes',
    });
    expect(minimize).not.toHaveBeenCalled();
    await go(router, '/app/tasks');
    expect(minimize).toHaveBeenCalledTimes(1);
  });

  test('the tab title carries the recording mark and loses it when the recording page goes away', async () => {
    document.title = 'Notulen — Simple PM';
    const { unmount } = await renderDom(<Harness />, { path: '/app' });
    expect(document.title).toBe(`${L.tabPrefix}Notulen — Simple PM`);
    unmount();
    await settle();
    expect(document.title).toBe('Notulen — Simple PM');
  });

  test('the tab-close warning is armed only while recording', async () => {
    const add = mock(window.addEventListener.bind(window));
    const real = window.addEventListener;
    window.addEventListener = add as never;
    try {
      await renderDom(<Harness active={false} />, { path: '/app' });
      expect(add.mock.calls.some((c) => c[0] === 'beforeunload')).toBe(false);
      await renderDom(<Harness />, { path: '/app' });
      expect(add.mock.calls.some((c) => c[0] === 'beforeunload')).toBe(true);
    } finally {
      window.addEventListener = real;
    }
  });
});
