/**
 * happy-dom globals for interactive DOM tests (`tests/dom/**` only). Import this module FIRST in a DOM
 * test file (`import '../support/dom-env';`): react-dom/client reads `window` once when it loads, so the
 * globals must exist before it. `setupDomFile()` in `dom-render.tsx` re-registers per file and tears down after.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator';

/** Origin the fake window reports; never contacted. */
export const DOM_URL = 'http://localhost/'; // test-only
/** Desktop viewport, so `visibleFrom="sm"` parts (the top bar) are on. */
const VIEWPORT = { width: 1280, height: 800 } as const;

type ActFlag = { IS_REACT_ACT_ENVIRONMENT?: boolean };

/** Installs the globals if they are not there yet (idempotent). */
export function registerDom() {
  if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register({ url: DOM_URL, ...VIEWPORT });
  // Tells React its updates run inside act(), which Testing Library wraps around every event.
  (globalThis as ActFlag).IS_REACT_ACT_ENVIRONMENT = true;
}

/** Removes the globals, so test files that run later in the same process see a server environment. */
export async function unregisterDom() {
  (globalThis as ActFlag).IS_REACT_ACT_ENVIRONMENT = undefined;
  if (GlobalRegistrator.isRegistered) await GlobalRegistrator.unregister();
}

/** Mantine's autosize `Textarea` listens to `document.fonts`, which happy-dom does not provide. */
export function stubDocumentFonts() {
  if (!document.fonts)
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { addEventListener() {}, removeEventListener() {}, ready: Promise.resolve() },
    });
}

registerDom();
