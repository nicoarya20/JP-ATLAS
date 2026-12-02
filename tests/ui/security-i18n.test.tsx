/** Security cards on the profile screens in two languages: Indonesian unchanged, English natural (area D). */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import { LinkedAccountsCard } from '../../app/components/profile/LinkedAccountsCard';
import { LoginHistoryCard } from '../../app/components/profile/LoginHistoryCard';
import { PasswordCard } from '../../app/components/profile/PasswordCard';
import { SessionsCard } from '../../app/components/profile/SessionsCard';
import { LocaleProvider } from '../../app/i18n';
import { methodMeta } from '../../app/lib/login-logs-api';
import { type DeviceSession, providerLabel } from '../../app/lib/profile-api';

async function render(locale: 'id' | 'en', node: ReactNode) {
  const handler = createStaticHandler([
    {
      id: 'root',
      path: '/',
      Component: () => (
        <QueryClientProvider client={new QueryClient()}>
          <LocaleProvider locale={locale}>{node}</LocaleProvider>
        </QueryClientProvider>
      ),
    },
  ]);
  const context = await handler.query(new Request('http://x/'));
  if (context instanceof Response) throw new Error(`Unexpected redirect ${context.status}`);
  return renderToString(
    <MantineProvider>
      <StaticRouterProvider
        router={createStaticRouter(handler.dataRoutes, context)}
        context={context}
        hydrate={false}
      />
    </MantineProvider>,
  );
}

const session = (id: string, token: string): DeviceSession => ({
  id,
  token,
  createdAt: '2026-10-01T08:00:00Z',
  updatedAt: '2026-10-20T08:00:00Z',
  expiresAt: '2026-11-01T08:00:00Z',
  ipAddress: '203.0.113.7', // test-only
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15',
});
const base = { currentToken: 'tok-a', loading: false, onChanged: () => undefined };

describe('security cards by language', () => {
  it('renders the sessions card in Indonesian and English', async () => {
    const sessions = [session('1', 'tok-a'), session('2', 'tok-b')];
    const id = await render('id', <SessionsCard {...base} sessions={sessions} />);
    expect(id).toContain('Perangkat yang sedang masuk');
    expect(id).toContain('Keluarkan 1 perangkat lain');
    const en = await render('en', <SessionsCard {...base} sessions={sessions} />);
    expect(en).toContain('Signed-in devices');
    expect(en).toContain('Sign out 1 other device');
    expect(en).toContain('This device');
    expect(en).not.toContain('Keluarkan');
  });

  it('renders the password and linked-accounts cards in English', async () => {
    const pw = await render(
      'en',
      <PasswordCard hasPassword loading={false} onChanged={() => undefined} />,
    );
    expect(pw).toContain('Current password');
    expect(pw).toContain('Change password');
    const linked = await render(
      'en',
      <LinkedAccountsCard
        accounts={[
          { id: 'a1', providerId: 'credential' },
          { id: 'a2', providerId: 'google' },
        ]}
        googleEnabled
        loading={false}
        onChanged={() => undefined}
      />,
    );
    expect(linked).toContain('Sign-in methods');
    expect(linked).toContain('Email &amp; password');
    expect(linked).toContain('Unlink');
  });

  it('renders the sign-in history card and method labels', async () => {
    const en = await render('en', <LoginHistoryCard rows={[]} total={1200} />);
    expect(en).toContain('Sign-in history');
    expect(en).toContain('1,200 sign-ins recorded');
    const id = await render('id', <LoginHistoryCard rows={[]} total={1200} />);
    expect(id).toContain('Riwayat masuk');
    expect(methodMeta('impersonation').label).toBe('Impersonasi');
    expect(methodMeta('impersonation', 'en').label).toBe('Impersonation');
    expect(methodMeta(null, 'en').label).toBe('Unknown');
    expect(providerLabel('credential')).toBe('Email & kata sandi');
    expect(providerLabel('credential', 'en')).toBe('Email & password');
  });
});
