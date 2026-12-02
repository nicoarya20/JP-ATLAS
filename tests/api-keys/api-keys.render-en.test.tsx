/** The key cells, scope picker and rate-limit line speak the page language (English or Indonesian). */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { KeyStatusBadge, ScopeChips } from '../../app/components/api-keys/ApiKeyCells';
import { ApiKeyActionsMenu } from '../../app/components/api-keys/ApiKeyTable';
import { ScopePicker } from '../../app/components/api-keys/ScopePicker';
import { LocaleProvider } from '../../app/i18n';
import type { ApiKeyRow } from '../../app/lib/api-keys-api';
import { rateLimitLabel, statusMeta } from '../../app/lib/api-keys-api';

const render = (node: React.ReactNode, locale: 'en' | 'id') =>
  renderToStaticMarkup(
    <MantineProvider>
      <LocaleProvider locale={locale}>{node}</LocaleProvider>
    </MantineProvider>,
  );

const SCOPES = [
  { id: 'tasks:read', label: 'Read tasks', description: 'List tasks', minRole: 'member' },
];

describe('API key copy', () => {
  it('names the key status in the page language', () => {
    expect(render(<KeyStatusBadge status="rotating" />, 'en')).toContain('Rotating');
    expect(render(<KeyStatusBadge status="rotating" />, 'id')).toContain('Rotasi');
    expect(statusMeta('en').revoked.hint).toBe('Permanent; kept as history only');
  });

  it('says "no scopes" in both languages', () => {
    expect(render(<ScopeChips scopes={[]} />, 'en')).toContain('No scopes');
    expect(render(<ScopeChips scopes={[]} />, 'id')).toContain('Tanpa scope');
  });

  it('words the rate limit line per language', () => {
    const k = { rateLimitMax: 5000, rateLimitTimeWindow: 7_200_000 };
    expect(rateLimitLabel(k)).toBe('5000 req / 2 jam');
    expect(rateLimitLabel(k, 'en')).toBe('5000 req / 2 h');
    expect(rateLimitLabel({ rateLimitMax: null, rateLimitTimeWindow: null }, 'en')).toBe(
      'No specific limit',
    );
  });

  it('labels the scope picker in English', () => {
    const html = render(
      <ScopePicker
        scopes={SCOPES}
        value={['tasks:read']}
        onChange={() => undefined}
        ownerRole="member"
      />,
      'en',
    );
    expect(html).toContain('Scopes (1 selected)');
    expect(html).toContain('Write / delete');
    expect(html).not.toContain('dipilih');
  });

  it('labels the actions menu button in English', () => {
    const k = { id: 'k1', status: 'active', enabled: true } as ApiKeyRow;
    const h = {
      busyId: null,
      onOpen: () => undefined,
      onEdit: () => undefined,
      onToggle: () => undefined,
      onRotate: () => undefined,
      onRevoke: () => undefined,
      onDelete: () => undefined,
      onFilterOwner: () => undefined,
    };
    expect(render(<ApiKeyActionsMenu k={k} h={h} />, 'en')).toContain('Key actions');
    expect(render(<ApiKeyActionsMenu k={k} h={h} />, 'id')).toContain('Aksi kunci');
  });
});
