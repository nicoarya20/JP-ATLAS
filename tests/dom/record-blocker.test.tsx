/**
 * The one router blocker of /app (React Router honours only the last registered): a dirty form mounted
 * together with the recording provider is still guarded, and a re-render while the recording question
 * is open (the clock ticks) does not open a second question.
 */
import '../support/dom-env';
import { describe, expect, mock, test } from 'bun:test';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { RecordAnywhereProvider } from '../../app/components/recording/RecordAnywhereProvider';
import type { LeaveGuard } from '../../app/lib/record-leave-guard';
import { DISCARD_TITLE, useBlockerGuard, useUnsavedGuard } from '../../app/lib/use-unsaved-guard';
import { act, fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

function DirtyForm() {
  useUnsavedGuard(true);
  return <p>dirty form</p>;
}

describe('one blocker per area', () => {
  test('a dirty form mounted in the same commit as the provider still blocks navigation', async () => {
    const { router, screen } = await renderDom(
      <RecordAnywhereProvider>
        <DirtyForm />
      </RecordAnywhereProvider>,
      { path: '/app/a' },
    );
    await settle();
    await act(async () => {
      void router.navigate('/app/b');
    });
    await settle();
    expect(router.state.location.pathname).toBe('/app/a');
    expect(screen.getByText(DISCARD_TITLE)).toBeTruthy();
  });

  test('re-rendering with a new guard identity while the question is open asks only once', async () => {
    let resolve: (ok: boolean) => void = () => {};
    const confirmLeave = mock(() => new Promise<boolean>((r) => (resolve = r)));
    function Page() {
      const [n, setN] = useState(0);
      // A new object every render, like the guard the provider rebuilt on each clock tick.
      const guard: LeaveGuard = { active: true, blocks: () => true, confirmLeave };
      useBlockerGuard(false, guard);
      return (
        <button type="button" onClick={() => setN(n + 1)}>
          tick {n}
        </button>
      );
    }
    const { router, screen } = await renderDom(<Page />, { path: '/app/a' });
    await act(async () => {
      void router.navigate('/dashboard');
    });
    await settle();
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByText(/^tick/));
      await settle();
    }
    expect(confirmLeave).toHaveBeenCalledTimes(1);
    await act(async () => resolve(true));
    await settle();
    expect(router.state.location.pathname).toBe('/dashboard');
  });

  test('a form that turns clean and navigates in the same flush is not blocked', async () => {
    function SaveForm() {
      const [dirty, setDirty] = useState(true);
      const [saved, setSaved] = useState(false);
      const navigate = useNavigate();
      useUnsavedGuard(dirty);
      useEffect(() => {
        if (saved) navigate('/app/b');
      }, [saved, navigate]);
      return (
        <button
          type="button"
          onClick={() => {
            setDirty(false);
            setSaved(true);
          }}
        >
          save
        </button>
      );
    }
    const { router, screen } = await renderDom(
      <RecordAnywhereProvider>
        <SaveForm />
      </RecordAnywhereProvider>,
      { path: '/app/a' },
    );
    fireEvent.click(screen.getByText('save'));
    await settle();
    expect(router.state.location.pathname).toBe('/app/b');
    expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
  });

  test('a second blocked navigation while the discard question is open does not stack another', async () => {
    const { router, screen } = await renderDom(
      <RecordAnywhereProvider>
        <DirtyForm />
      </RecordAnywhereProvider>,
      { path: '/app/a' },
    );
    await act(async () => {
      void router.navigate('/app/b');
    });
    await settle();
    await act(async () => {
      void router.navigate('/app/c');
    });
    await settle();
    expect(screen.getAllByText(DISCARD_TITLE)).toHaveLength(1);
  });
});
