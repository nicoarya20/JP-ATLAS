/** Shared page header (DOM): the title is the page's one <h1>, and the back link returns to its page. */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import { Button } from '@mantine/core';
import { PageHeader } from '../../app/components/ui/PageHeader';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

describe('PageHeader', () => {
  test('the title renders as the single level-1 heading, with its description', async () => {
    const { screen } = await renderDom(
      <PageHeader title="Proyek" description="Semua proyek yang Anda ikuti." />,
    );
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings.map((h) => h.textContent)).toEqual(['Proyek']);
    expect(screen.getByText('Semua proyek yang Anda ikuti.')).toBeTruthy();
  });

  test('the back link navigates to its target', async () => {
    const { screen, router } = await renderDom(
      <PageHeader title="Detail tugas" back={{ to: '/app/tasks', label: 'Kembali ke Tugas' }} />,
      { path: '/app/tasks/t1' },
    );
    fireEvent.click(screen.getByRole('link', { name: 'Kembali ke Tugas' }));
    await settle();
    expect(router.state.location.pathname).toBe('/app/tasks');
  });

  test('action buttons are rendered and clickable', async () => {
    let clicks = 0;
    const { screen } = await renderDom(
      <PageHeader title="Tugas" actions={<Button onClick={() => clicks++}>Tugas baru</Button>} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tugas baru' }));
    expect(clicks).toBe(1);
  });
});
