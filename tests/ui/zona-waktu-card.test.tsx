/**
 * QC-09: the Zona waktu tim card in Pengaturan › Identitas. Rendered on the server like the page
 * is, with the query cache seeded the way a finished GET leaves it.
 */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import {
  type TeamTimeZoneData,
  ZonaWaktuCard,
  zoneName,
} from '../../app/components/admin/settings/zona-waktu.card';

async function render(data?: TeamTimeZoneData): Promise<string> {
  const client = new QueryClient();
  if (data) client.setQueryData(['team-time-zone'], data);
  // The card calls useRevalidator, which needs a data router around it.
  const handler = createStaticHandler([{ path: '/', Component: ZonaWaktuCard }]);
  const context = await handler.query(new Request('http://localhost/'));
  if (context instanceof Response) throw new Error('unexpected redirect');
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MantineProvider>
        <StaticRouterProvider router={router} context={context} hydrate={false} />
      </MantineProvider>
    </QueryClientProvider>,
  );
}

const checkedValue = (html: string) =>
  /<input[^>]*value="([^"]+)"[^>]*checked=""/.exec(html)?.[1] ??
  /<input[^>]*checked=""[^>]*value="([^"]+)"/.exec(html)?.[1];

describe('ZonaWaktuCard', () => {
  it('says it is loading before the setting arrives', async () => {
    expect(await render()).toContain('Memuat zona waktu tim');
  });

  it('offers WIB, WITA and WIT with their regions, the zone in force already checked', async () => {
    const html = await render({
      stored: null,
      fallback: 'Asia/Jakarta',
      effective: 'Asia/Jakarta',
    });
    for (const label of ['WIB (Asia/Jakarta)', 'WITA (Asia/Makassar)', 'WIT (Asia/Jayapura)'])
      expect(html).toContain(label);
    expect(html).toContain('Maluku dan Papua');
    expect(html).toContain('Bawaan: WIB (Asia/Jakarta).');
    expect(checkedValue(html)).toBe('Asia/Jakarta');
    // Nothing stored: the reset button has nothing to undo, and nothing changed yet to save.
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Kembalikan ke bawaan/s);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Simpan zona waktu/s);
  });

  it('a stored WITA shows as the chosen zone and enables the reset', async () => {
    const html = await render({
      stored: 'Asia/Makassar',
      fallback: 'Asia/Jakarta',
      effective: 'Asia/Makassar',
    });
    expect(html).toContain('Diubah');
    expect(checkedValue(html)).toBe('Asia/Makassar');
    expect(html).not.toMatch(
      /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Kembalikan ke bawaan/s,
    );
  });

  it('zoneName labels the three zones and passes an env-only zone through', () => {
    expect(zoneName('Asia/Makassar')).toBe('WITA (Asia/Makassar)');
    expect(zoneName('Asia/Singapore')).toBe('Asia/Singapore');
  });
});
