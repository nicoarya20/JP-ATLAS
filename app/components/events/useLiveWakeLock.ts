/**
 * Screen wake lock of a live recording, taken again when the tab comes back (the browser drops it
 * when hidden), and whether the tab was hidden meanwhile (recording may have paused on some phones).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** Wake lock state while `active` (recording); `acquire` once recording starts, `release` at the end. */
export function useLiveWakeLock(active: boolean) {
  const [wakeLockOk, setWakeLockOk] = useState(true);
  const [wasHidden, setWasHidden] = useState(false);
  const wake = useRef<WakeLockSentinel | null>(null);

  const acquire = useCallback(async () => {
    const wl = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
    if (!wl) {
      setWakeLockOk(false);
      return;
    }
    try {
      wake.current = await wl.request('screen');
    } catch {
      // Refused (battery saver, hidden tab): the permanent warning tells the reader to keep the screen on.
      setWakeLockOk(false);
    }
  }, []);

  const release = useCallback(() => {
    const lock = wake.current;
    wake.current = null;
    lock?.release().catch(() => {
      // Already released by the browser when the tab was hidden: nothing left to free.
    });
  }, []);

  useEffect(() => {
    if (!active) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') setWasHidden(true);
      else void acquire();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [active, acquire]);

  const resetHidden = useCallback(() => setWasHidden(false), []);
  return { wakeLockOk, wasHidden, resetHidden, acquire, release };
}
