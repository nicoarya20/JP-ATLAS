/** Account name/email in the account menu (DOM): long values ellipsize inside the menu and stay readable. */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { Menu, UnstyledButton } from '@mantine/core';
import {
  AccountIdentity,
  AccountMenuItem,
  identityTitle,
} from '../../app/components/account/AccountIdentity';
import { renderDom, setupDomFile } from '../support/dom-render';

setupDomFile();

const LONG_NAME = 'Nico Arya Putra Laksana 2OlO4l32'; // test-only
const LONG_EMAIL = 'nico.arya.putra.laksana.2olo4l32@contoh-perusahaan.example'; // test-only
/** Text sizes the user can pick (cookie `mk-text-size`). */
const TEXT_SCALES = [1, 1.25, 1.5] as const;
/** happy-dom serializes a zero length as `0` or `0px`. */
const ZERO = /^0(px)?$/;

function identityOf(root: HTMLElement): HTMLElement {
  const el = root.querySelector<HTMLElement>('[data-account-identity]');
  if (!el) throw new Error('account identity column not rendered');
  return el;
}

/** Each line of the column is a Mantine Text cut to one line with an ellipsis. */
function expectTruncatedLines(identity: HTMLElement, lines: string[]) {
  const texts = [...identity.querySelectorAll<HTMLElement>('p')];
  expect(texts.map((t) => t.textContent)).toEqual(lines);
  for (const t of texts) expect(t.getAttribute('data-truncate')).toBe('end');
}

describe('AccountMenuItem', () => {
  for (const scale of TEXT_SCALES) {
    test(`at text size ${scale} a long name and email ellipsize inside the menu item`, async () => {
      const { screen } = await renderDom(
        <Menu opened width={240}>
          <Menu.Target>
            <UnstyledButton>Menu akun</UnstyledButton>
          </Menu.Target>
          <Menu.Dropdown>
            <AccountMenuItem
              name={LONG_NAME}
              email={LONG_EMAIL}
              image={null}
              active
              disabled
              onClick={() => {}}
            />
          </Menu.Dropdown>
        </Menu>,
        { scale },
      );
      const item = screen.getByRole('menuitem');
      // The item label is `flex: 1`; without min-width 0 it grows to the text and leaves the dropdown.
      const label = item.querySelector<HTMLElement>('.mantine-Menu-itemLabel');
      expect(label?.style.minWidth).toMatch(ZERO);
      for (const section of item.querySelectorAll<HTMLElement>('.mantine-Menu-itemSection')) {
        expect(section.style.flexShrink).toBe('0');
      }
      const identity = identityOf(item);
      expect(identity.style.minWidth).toMatch(ZERO);
      expectTruncatedLines(identity, [LONG_NAME, LONG_EMAIL]);
      expect(identity.getAttribute('title')).toBe(`${LONG_NAME}\n${LONG_EMAIL}`);
    });
  }
});

describe('AccountIdentity', () => {
  test('the name never forces width: it shrinks (min-width 0) beside a badge that keeps its size', async () => {
    const { container } = await renderDom(
      <AccountIdentity name={LONG_NAME} email={LONG_EMAIL} badge={<span>Admin</span>} />,
    );
    const identity = identityOf(container);
    const name = identity.querySelector<HTMLElement>('p');
    expect(name?.style.minWidth).toMatch(ZERO);
    expect(identity.style.flex).toContain('1');
    expectTruncatedLines(identity, [LONG_NAME, LONG_EMAIL]);
  });

  test('the full value rides on title, not a Tooltip, so it is safe inside Menu.Target', async () => {
    const { container } = await renderDom(<AccountIdentity name={LONG_NAME} email={LONG_EMAIL} />);
    expect(identityOf(container).getAttribute('title')).toBe(identityTitle(LONG_NAME, LONG_EMAIL));
  });

  test('without an email only the name line renders and the title is just the name', async () => {
    const { container } = await renderDom(<AccountIdentity name={LONG_NAME} email="" />);
    const identity = identityOf(container);
    expectTruncatedLines(identity, [LONG_NAME]);
    expect(identity.getAttribute('title')).toBe(LONG_NAME);
  });
});
