/**
 * Meeting minutes export (DOM): the print page shows every section, the appendices only when they
 * were ticked, the "reviewed by" footer, and print CSS that cannot be broken out of; the export
 * button stays disabled with the missing step and builds the preview link from the ticks.
 */
import '../support/dom-env';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { MinutesExportButton } from '../../app/components/events/MinutesExportButton';
import { MinutesPrintView } from '../../app/components/events/MinutesPrintView';
import { cssString, minutesPrintCss } from '../../app/components/events/minutes-print.styles';
import { eventMinutesId as M } from '../../app/i18n/eventMinutes.id';
import type { MinutesView } from '../../server/event/minutes.print';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const TZ = 'Asia/Jakarta'; // test-only

function minutes(over: Partial<MinutesView> = {}): MinutesView {
  return {
    event: {
      id: 'e1',
      title: 'Rapat anggaran',
      startsAt: '2026-12-02T02:00:00.000Z',
      endsAt: '2026-12-02T03:00:00.000Z',
      locationType: 'offline',
      locationText: 'Ruang 3',
      project: 'Proyek Atlas',
      organiser: 'Ani',
      attendees: ['Ani', 'Budi'],
    },
    body: 'Rapat membahas anggaran.',
    withOutcomes: true,
    decisions: ['Rilis ditunda ke Januari'],
    information: [],
    questions: ['Siapa vendor-nya?'],
    tasks: [
      {
        id: 't1',
        number: 12,
        title: 'Siapkan anggaran',
        assignee: 'Budi',
        dueDate: '2026-12-10',
        status: 'in_progress',
      },
    ],
    hiddenTaskCount: 0,
    review: { by: 'Ani', at: '2026-12-02T05:00:00.000Z' },
    transcripts: null,
    photos: null,
    ...over,
  };
}

describe('MinutesPrintView', () => {
  let realPrint: typeof window.print;
  beforeEach(() => {
    realPrint = window.print;
  });
  afterEach(() => {
    window.print = realPrint;
  });

  test('shows the header facts, every section and the reviewer footer', async () => {
    const { screen } = await renderDom(<MinutesPrintView view={minutes()} timeZone={TZ} />);
    for (const text of [
      'Rapat anggaran',
      'Proyek Atlas',
      'Rabu, 2 Desember 2026',
      '09.00–10.00',
      'Ruang 3',
      'Ani, Budi',
      'Rapat membahas anggaran.',
      'Rilis ditunda ke Januari',
      'Siapa vendor-nya?',
      '#12 Siapkan anggaran',
      'Kamis, 10 Desember 2026',
      'Sedang dikerjakan',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    for (const heading of [M.doc.decisions, M.doc.information, M.doc.questions, M.doc.tasks]) {
      expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
    }
    expect(screen.getByText(M.doc.empty)).toBeTruthy(); // no information items
    expect(screen.getByTestId('minutes-footer').textContent).toBe(
      'Disusun dengan bantuan AI, ditinjau oleh Ani pada Rabu, 2 Desember 2026',
    );
    expect(screen.queryByText(M.doc.appendixTranscript)).toBeNull();
    expect(screen.queryByText(M.doc.appendixPhotos)).toBeNull();
  });

  test('prints the appendices only when they were ticked', async () => {
    const view = minutes({
      transcripts: [{ id: 'r1', createdAt: '2026-12-02T02:05:00.000Z', text: 'Budi: Siap.' }],
      photos: [{ id: 'p1', imageUrl: '/api/app/events/e1/note/photos/p1/image' }],
    });
    const { screen } = await renderDom(<MinutesPrintView view={view} timeZone={TZ} />);
    expect(screen.getByRole('heading', { name: M.doc.appendixTranscript })).toBeTruthy();
    expect(screen.getByText('Budi: Siap.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: M.doc.appendixPhotos })).toBeTruthy();
    const img = screen.getByAltText(M.doc.photoAlt(1)) as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('/api/app/events/e1/note/photos/p1/image');
  });

  test('an event without a project prints no outcome sections and no unknown reviewer', async () => {
    const view = minutes({
      withOutcomes: false,
      decisions: [],
      questions: [],
      tasks: [],
      review: { by: null, at: null },
    });
    const { screen } = await renderDom(<MinutesPrintView view={view} timeZone={TZ} />);
    expect(screen.getByText('Rapat membahas anggaran.')).toBeTruthy();
    for (const heading of [M.doc.decisions, M.doc.information, M.doc.questions, M.doc.tasks]) {
      expect(screen.queryByRole('heading', { name: heading })).toBeNull();
    }
    expect(screen.getByTestId('minutes-footer').textContent).toBe(M.doc.footerUnreviewed);
  });

  test('a guest outside the project reads the task count only', async () => {
    const view = minutes({ tasks: [], hiddenTaskCount: 3 });
    const { screen } = await renderDom(<MinutesPrintView view={view} timeZone={TZ} />);
    expect(screen.getByText(M.doc.tasksHidden(3))).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('the toolbar opens the print dialog and carries the A4 print CSS', async () => {
    const print = mock(() => {});
    window.print = print;
    const { screen } = await renderDom(<MinutesPrintView view={minutes()} timeZone={TZ} />);
    fireEvent.click(screen.getByRole('button', { name: M.toolbar.print }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: M.toolbar.back }).getAttribute('href')).toBe(
      '/app/events/e1/notes',
    );
    // Mantine adds its own <style> elements; ours is the one with the page rules.
    const css =
      [...document.querySelectorAll('style')]
        .map((s) => s.textContent ?? '')
        .find((t) => t.includes('@page')) ?? '';
    expect(css).toContain('size: A4');
    expect(css).toContain('counter(page)');
    expect(css).toContain('ditinjau oleh Ani');
  });
});

describe('print CSS escaping', () => {
  /** The CSS with every escape removed: what is left between quotes must hold no raw breakout. */
  const unescapedQuotes = (css: string) => css.replace(/\\[0-9a-f]{1,6} /g, '');

  test('quotes, backslashes and angle brackets become hex escapes', () => {
    expect(cssString('a"b\\c<d>')).toBe('"a\\22 b\\5c c\\3c d\\3e "');
  });

  test('a form feed cannot end the string and inject a rule', () => {
    const name = 'Ani\f}body{display:none}';
    expect(cssString(name)).toBe('"Ani\\c }body{display:none}"');
    const css = minutesPrintCss(`ditinjau oleh ${name}`, { page: 'Halaman ', of: ' dari ' });
    expect(css).not.toContain('\f');
    // The injected text stays inside one string literal: no raw quote or control char around it.
    const literal = css.match(/@bottom-left \{ content: ("[^"\n\f]*");/)?.[1] ?? '';
    expect(literal).toContain('body{display:none}');
    const inner = unescapedQuotes(literal).slice(1, -1);
    expect([...inner].some((c) => c === '"' || c.charCodeAt(0) < 0x20)).toBe(false);
  });

  test('every control character is escaped', () => {
    for (let code = 0; code < 0x20; code++) {
      expect(cssString(`a${String.fromCharCode(code)}b`)).toBe(`"a\\${code.toString(16)} b"`);
    }
    expect(cssString('a\x7fb')).toBe('"a\\7f b"');
  });

  test('a name cannot close the style element', () => {
    const css = minutesPrintCss('</style><script>x</script>', { page: 'Halaman ', of: ' dari ' });
    expect(css).not.toContain('</style>');
    expect(css).not.toContain('<script>');
  });
});

describe('MinutesExportButton', () => {
  test('stays disabled with the missing step while blocked', async () => {
    const { screen } = await renderDom(
      <MinutesExportButton eventId="e1" blocked="confirmOutcomes" />,
    );
    const button = screen.getByRole('button', { name: M.exportButton }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByLabelText(M.exportBlocked.confirmOutcomes)).toBeTruthy();
  });

  test('builds the preview link from the ticked appendices', async () => {
    const { screen } = await renderDom(<MinutesExportButton eventId="e1" />);
    fireEvent.click(screen.getByRole('button', { name: M.exportButton }));
    await settle();
    const link = () => screen.getByRole('link', { name: M.openPreview });
    expect(link().getAttribute('href')).toBe('/app/events/e1/minutes/print');
    expect(link().getAttribute('target')).toBe('_blank');
    fireEvent.click(screen.getByLabelText(M.includeTranscript));
    fireEvent.click(screen.getByLabelText(M.includePhotos));
    await settle();
    expect(link().getAttribute('href')).toBe('/app/events/e1/minutes/print?transcript=1&photos=1');
  });
});
