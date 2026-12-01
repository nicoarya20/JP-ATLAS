/** Screen ⑦ (05-events #10): the confirmed outcomes on the event detail and the read-only digest. */
import { describe, expect, it } from 'bun:test';
import { EventDetailView } from '../../app/components/events/EventDetailView';
import { OUTCOMES_COPY as C } from '../../app/components/events/event-outcomes.copy';
import { groupOutcomes } from '../../app/components/events/event-outcomes.view';
import { OutcomeDigest, OutcomesSummary } from '../../app/components/events/OutcomesSummary';
import { CLOCK, detail, render } from '../app/event-detail.fixtures';
import { outcome, outcomesView } from './event-outcomes.fixtures';

const CONFIRMED = outcomesView({
  note: { status: 'confirmed', updatedAt: 'v2', revision: 4, stale: false },
  items: [
    outcome({ status: 'confirmed', taskId: 't-1' }),
    outcome({ id: 'o-2', kind: 'decision', text: 'Rilis hari Jumat', status: 'confirmed' }),
    outcome({ id: 'o-3', kind: 'info', text: 'Kantor libur Senin', status: 'confirmed' }),
    outcome({ id: 'o-4', kind: 'question', text: 'Siapa yang presentasi?', status: 'confirmed' }),
    outcome({ id: 'o-5', kind: 'decision', text: 'Usulan yang diabaikan', status: 'discarded' }),
  ],
  createdTasks: [
    { id: 't-1', number: 16, title: 'Siapkan materi demo', status: 'todo' },
    { id: 't-2', number: 17, title: 'Kirim notulensi', status: 'done' },
  ],
  createdTaskCount: 2,
  can: { extract: false, edit: false, confirm: false, reasons: { confirm: 'WRONG_STATE' } },
});

describe('OutcomesSummary (⑦)', () => {
  it('shows the badge, each created task as a link with its status, then the digest', async () => {
    const html = await render(<OutcomesSummary view={CONFIRMED} />);
    expect(html).toContain(C.confirmedBadge(2));
    expect(html).toContain(C.taskRef(16, 'Siapkan materi demo'));
    expect(html).toContain('href="/app/tasks/16"');
    expect(html).toContain('href="/app/tasks/17"');
    expect(html).toContain('Belum dikerjakan');
    expect(html).toContain('Selesai');
    for (const word of [
      'Keputusan',
      'Informasi',
      'Pertanyaan',
      'Rilis hari Jumat',
      'Kantor libur Senin',
    ]) {
      expect(html).toContain(word);
    }
    expect(html).not.toContain('Usulan yang diabaikan');
  });

  it('says so when the meeting made no task', async () => {
    const html = await render(
      <OutcomesSummary view={{ items: [], createdTasks: [], createdTaskCount: 0 }} />,
    );
    expect(html).toContain(C.confirmedBadge(0));
    expect(html).toContain(C.noCreated);
    expect(html).toContain(C.summaryEmpty);
  });

  it('shows a guest outside the project the count but no task names', async () => {
    const view = { items: [], createdTasks: [], createdTaskCount: 2 };
    const html = await render(<OutcomesSummary view={view} />);
    expect(html).toContain(C.confirmedBadge(2));
    expect(html).toContain(C.createdHidden);
    expect(html).not.toContain(C.noCreated);
  });

  it('the digest lists only the kinds that have items, in order', async () => {
    const { summary } = groupOutcomes(CONFIRMED.items);
    const html = await render(<OutcomeDigest summary={{ ...summary, info: [] }} />);
    expect(html).not.toContain('Informasi');
    expect(html.indexOf('Keputusan')).toBeLessThan(html.indexOf('Pertanyaan'));
  });

  it('appears on the detail of a confirmed project event, and not before', async () => {
    const note = { body: 'Isi rapat', status: 'confirmed' as const, updatedAt: 'v2' };
    const confirmed = detail({ note, noteStatus: 'confirmed', noteTasks: 2 });
    const html = await render(
      <EventDetailView event={confirmed} clock={CLOCK} outcomes={CONFIRMED} />,
    );
    expect(html).toContain(C.resultTitle);
    expect(html).toContain(C.taskRef(17, 'Kirim notulensi'));
    const open = detail({ note: { ...note, status: 'waiting_confirm' } });
    const before = await render(
      <EventDetailView event={open} clock={CLOCK} outcomes={outcomesView()} />,
    );
    expect(before).not.toContain(C.resultTitle);
  });
});
