/** The top progress bar is labelled in the page language (DOM: Mantine draws it only after mount). */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { RouteProgress } from '../../app/components/RouteProgress';
import { LocaleProvider } from '../../app/i18n';
import { renderDom, setupDomFile } from '../support/dom-render';

setupDomFile();

describe('RouteProgress', () => {
  test('is labelled "Memuat" in Indonesian and "Loading" in English', async () => {
    const id = await renderDom(
      <LocaleProvider locale="id">
        <RouteProgress />
      </LocaleProvider>,
    );
    expect(id.container.ownerDocument.querySelector('[aria-label="Memuat"]')).not.toBeNull();
    id.unmount();
    await renderDom(
      <LocaleProvider locale="en">
        <RouteProgress />
      </LocaleProvider>,
    );
    expect(document.querySelector('[aria-label="Loading"]')).not.toBeNull();
    expect(document.querySelector('[aria-label="Memuat"]')).toBeNull();
  });
});
