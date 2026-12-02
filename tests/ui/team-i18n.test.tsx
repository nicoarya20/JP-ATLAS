/** Team area in two languages: Indonesian unchanged, English natural (area D). */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import { TeamEmpty } from '../../app/components/team/TeamEmpty';
import { sortOptions } from '../../app/components/team/TeamFilters';
import { roleLine } from '../../app/components/team/TeamPersonCard';
import { TeamSummaryLine } from '../../app/components/team/TeamSummaryLine';
import { subtitleOf } from '../../app/components/team/team.detail.copy';
import { LocaleProvider } from '../../app/i18n';
import { ApiError } from '../../app/lib/http';
import { teamErrorMessage } from '../../app/lib/team-api';
import { availabilityText, shortDate } from '../../app/lib/team-availability';
import { personErrorMessage } from '../../app/lib/team-person-api';

async function render(locale: 'id' | 'en', node: ReactNode): Promise<string> {
  const handler = createStaticHandler([
    {
      id: 'root',
      path: '/',
      Component: () => <LocaleProvider locale={locale}>{node}</LocaleProvider>,
    },
  ]);
  const context = await handler.query(new Request('http://x/'));
  if (context instanceof Response) throw new Error(`Unexpected redirect ${context.status}`);
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(
    <MantineProvider>
      <StaticRouterProvider router={router} context={context} hydrate={false} />
    </MantineProvider>,
  );
}

const ATLAS = { id: 'p-atlas', name: 'Atlas', role: 'member' } as const; // test-only
const BORNEO = { id: 'p-borneo', name: 'Borneo', role: 'manager' } as const; // test-only

describe('Team copy by language', () => {
  it('renders the empty state and summary line in each language', async () => {
    expect(await render('id', <TeamEmpty filtered={false} clearTo="/app/team" />)).toContain(
      'Belum ada orang di tim ini',
    );
    expect(await render('en', <TeamEmpty filtered={false} clearTo="/app/team" />)).toContain(
      'No one on this team yet',
    );
    const en = await render('en', <TeamSummaryLine scope="Atlas" people={2} />);
    expect(en).toContain('2 people');
  });

  it('spells roles, sort options and the leave line per language', () => {
    expect(roleLine([ATLAS, BORNEO])).toBe('Anggota · Atlas; Pengelola · Borneo');
    expect(roleLine([ATLAS, BORNEO], 'en')).toBe('Member · Atlas; Manager · Borneo');
    expect(roleLine([], 'en')).toBe('No shared projects');
    expect(sortOptions(true, 'en').map((o) => o.label)).toEqual(['Name', 'Most active tasks']);
    expect(availabilityText({ kind: 'on_leave', until: '2026-10-16' }, 'en')).toBe(
      'On leave until 16 Oct',
    );
    expect(availabilityText({ kind: 'on_leave', until: '2026-10-16' })).toBe('Cuti sampai 16 Okt');
    expect(shortDate('2026-10-16', 'en')).toBe('16 Oct');
  });

  it('words the person subtitle and the error messages', () => {
    expect(
      subtitleOf(
        [
          { name: 'A', role: 'Member' },
          { name: 'B', role: 'Member' },
        ],
        'en',
      ),
    ).toBe('2 shared projects');
    expect(subtitleOf([])).toBe('Belum ada proyek bersama.');
    const notFound = new ApiError({ status: 404, code: 'NOT_FOUND', message: 'x' });
    expect(personErrorMessage(notFound, 'en')).toBe(
      "This person doesn't exist or you don't have access.",
    );
    expect(teamErrorMessage(notFound, 'en')).toContain('All projects');
    expect(teamErrorMessage(notFound)).toContain('Semua proyek');
  });
});
