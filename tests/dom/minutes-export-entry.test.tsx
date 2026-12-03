/**
 * Where "Ekspor PDF" lives (owner complaint 3 Dec 2026): the event detail shows it, with "Buka
 * notulensi", exactly when the export is allowed (project event: outcomes confirmed; no project:
 * minutes final), and the notes page keeps a disabled button that names the missing step.
 */
import '../support/dom-env';
import { describe, expect, test } from 'bun:test';
import type { EventNoteStatus } from '@server/pm/enums';
import { EventDetailView } from '../../app/components/events/EventDetailView';
import { EventNotesPage } from '../../app/components/events/EventNotesPage';
import { MinutesExportButton } from '../../app/components/events/MinutesExportButton';
import { minutesExportBlock } from '../../app/components/events/minutes-export.rule';
import { eventMinutesId as M } from '../../app/i18n/eventMinutes.id';
import { eventOutcomesId as O } from '../../app/i18n/eventOutcomes.id';
import { eventsId as E } from '../../app/i18n/events.id';
import type { EventDetail } from '../../app/lib/events-api';
import type { OutcomesView } from '../../app/lib/events-outcomes-api';
import { CLOCK, detail } from '../app/event-detail.fixtures';
import { renderDom, setupDomFile } from '../support/dom-render';
import { outcomesView, readerView } from '../ui/event-outcomes.fixtures';

setupDomFile();

const withNote = (status: EventNoteStatus, over: Partial<EventDetail> = {}) =>
  detail({
    noteStatus: status,
    note: { body: 'Catatan rapat.', status, updatedAt: '2026-10-20T02:00:00.000Z' },
    can: { cancel: true, trash: true, update: true, writeNote: true },
    ...over,
  });

/**
 * A viewer who may not write the minutes: the read-only text renders instead of the editor, whose
 * autosize textarea needs `document.fonts`, which the test DOM lacks.
 */
const READER: Partial<EventDetail> = { can: { cancel: true, trash: true, update: true } };

const exportButton = (screen: Awaited<ReturnType<typeof renderDom>>['screen']) =>
  screen.queryByRole('button', { name: M.exportButton });

describe('minutesExportBlock', () => {
  test('a project event needs confirmed outcomes; who may confirm is told to, others wait', () => {
    expect(minutesExportBlock(true, 'confirmed', false)).toBeNull();
    expect(minutesExportBlock(true, 'waiting_confirm', true)).toBe('confirmOutcomes');
    expect(minutesExportBlock(true, 'draft', false)).toBe('waitingConfirm');
    expect(minutesExportBlock(true, null, true)).toBe('confirmOutcomes');
  });

  test('an event without a project needs final minutes', () => {
    expect(minutesExportBlock(false, 'confirmed', false)).toBeNull();
    expect(minutesExportBlock(false, 'draft', true)).toBe('markFinal');
    expect(minutesExportBlock(false, null, false)).toBe('markFinal');
  });
});

describe('event detail: Ekspor PDF', () => {
  const show = (e: EventDetail) => renderDom(<EventDetailView event={e} clock={CLOCK} />);

  test('a project event with confirmed outcomes offers the export and the notes page', async () => {
    const { screen } = await show(withNote('confirmed'));
    expect(screen.getAllByRole('button', { name: M.exportButton })).toHaveLength(1);
    expect(exportButton(screen)?.hasAttribute('disabled')).toBe(false);
    const open = screen.getByRole('link', { name: E.notes.openNotes });
    expect(open.getAttribute('href')).toBe('/app/events/ev-1/notes?langkah=teks');
  });

  test('a project event awaiting confirmation shows no export button', async () => {
    const { screen } = await show(withNote('waiting_confirm', READER));
    // The card rendered (its entry into the outcomes is there), just without the export.
    expect(screen.getByRole('link', { name: E.notes.seeResult })).toBeTruthy();
    expect(exportButton(screen)).toBeNull();
  });

  test('an event without a project offers the export once the minutes are final', async () => {
    const { screen } = await show(withNote('confirmed', { project: null }));
    expect(screen.getAllByRole('button', { name: M.exportButton })).toHaveLength(1);
    expect(screen.getByRole('link', { name: E.notes.openNotes })).toBeTruthy();
  });

  test('an event without a project and draft minutes shows no export button', async () => {
    const { screen } = await show(withNote('draft', { project: null, ...READER }));
    expect(screen.getByText('Catatan rapat.')).toBeTruthy();
    expect(exportButton(screen)).toBeNull();
    expect(screen.queryByRole('link', { name: E.notes.openNotes })).toBeNull();
  });
});

describe('notes page: disabled reason', () => {
  const page = (event: EventDetail, outcomes: OutcomesView | null) =>
    renderDom(
      <EventNotesPage
        step="tugas"
        event={event}
        outcomes={outcomes}
        photos={[]}
        aiEnabled
        photoReason={null}
        recordings={[]}
        recordingReason={null}
        viewerId="u-ana"
        timeZone={CLOCK.timeZone}
        loadedAt={CLOCK.now}
      />,
    );

  const disabledWith = async (
    event: EventDetail,
    outcomes: OutcomesView | null,
    reason: string,
  ) => {
    const { screen } = await page(event, outcomes);
    expect(exportButton(screen)?.hasAttribute('disabled')).toBe(true);
    expect(screen.getByLabelText(reason)).toBeTruthy();
  };

  test('asks whoever may confirm to confirm the outcomes', () =>
    disabledWith(withNote('waiting_confirm'), outcomesView(), M.exportBlocked.confirmOutcomes));

  test('tells someone who may not confirm who it waits on', () =>
    disabledWith(withNote('waiting_confirm'), readerView(), M.exportBlocked.waitingConfirm));

  test('asks to mark the minutes final on an event without a project', () =>
    disabledWith(
      withNote('draft', { project: null }),
      outcomesView({ note: { ...outcomesView().note, status: 'draft' }, items: [] }),
      M.exportBlocked.markFinal,
    ));
});

describe('notes page: closed minutes', () => {
  const closed = (event: EventDetail) =>
    renderDom(
      <EventNotesPage
        step="teks"
        event={event}
        outcomes={outcomesView({
          note: { ...outcomesView().note, status: 'confirmed' },
          items: [],
        })}
        photos={[]}
        aiEnabled
        photoReason={null}
        recordings={[]}
        recordingReason={null}
        viewerId="u-ana"
        timeZone={CLOCK.timeZone}
        loadedAt={CLOCK.now}
      />,
    );

  test('an event without a project says the minutes are final, not that outcomes are confirmed', async () => {
    const { screen } = await closed(withNote('confirmed', { project: null }));
    expect(screen.getByText(O.outcomes.alreadyFinal)).toBeTruthy();
    expect(screen.queryByText(O.outcomes.alreadyConfirmed)).toBeNull();
    expect(screen.queryByRole('heading', { name: O.outcomes.resultTitle })).toBeNull();
    expect(exportButton(screen)?.hasAttribute('disabled')).toBe(false);
  });

  test('a project event still says the outcomes are confirmed', async () => {
    const { screen } = await closed(withNote('confirmed'));
    expect(screen.getByText(O.outcomes.alreadyConfirmed)).toBeTruthy();
    expect(screen.queryByText(O.outcomes.alreadyFinal)).toBeNull();
  });
});

describe('MinutesExportButton', () => {
  test('is enabled without a block', async () => {
    const { screen } = await renderDom(<MinutesExportButton eventId="e1" />);
    expect(exportButton(screen)?.hasAttribute('disabled')).toBe(false);
  });
});
