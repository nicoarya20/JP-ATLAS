/** Components of area A render in English inside a LocaleProvider and stay Indonesian without one. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { WelcomeBanner } from '../../app/components/home/WelcomeBanner';
import { InboxEmpty } from '../../app/components/inbox/InboxEmpty';
import { LocaleProvider } from '../../app/i18n';

const render = (node: React.ReactNode, locale?: 'en' | 'id') =>
  renderToStaticMarkup(
    <MantineProvider>
      {locale ? <LocaleProvider locale={locale}>{node}</LocaleProvider> : node}
    </MantineProvider>,
  );

describe('area A components', () => {
  it('greets in English with the English dictionary', () => {
    const html = render(
      <WelcomeBanner dateLabel="Wednesday 7 October 2026" greeting="sore" name="Nico" />,
      'en',
    );
    expect(html).toContain('Wednesday 7 October 2026 · Good afternoon, Nico');
    expect(html).toContain('Your day at a glance');
  });

  it('keeps the Indonesian greeting without a provider', () => {
    const html = render(
      <WelcomeBanner dateLabel="Rabu, 7 Oktober 2026" greeting="sore" name="Nico" />,
    );
    expect(html).toContain('Rabu, 7 Oktober 2026 · Selamat sore, Nico');
  });

  it('writes the empty Inbox lanes in English', () => {
    expect(render(<InboxEmpty lane="action" onShowNews={() => undefined} />, 'en')).toContain(
      'All clear',
    );
    expect(render(<InboxEmpty lane="info" onShowNews={() => undefined} />, 'en')).toContain(
      'No updates yet',
    );
    expect(render(<InboxEmpty lane="info" onShowNews={() => undefined} />)).toContain(
      'Belum ada kabar',
    );
  });
});
