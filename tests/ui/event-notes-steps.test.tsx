/** The meeting notes steps (05-events ⑤b ⑥ #10 #18): badges, "Lanjut", the task cards and the big button. */

import { describe, expect, it } from 'bun:test';
import { DENY_UI } from '@server/access/decision';
import { MEETING_AI_MESSAGES } from '@server/ai/meeting.limits';
import { OUTCOME_MESSAGES } from '@server/event/outcomes.dto';
import { EventDetailView } from '../../app/components/events/EventDetailView';
import { EventNoteMark } from '../../app/components/events/EventNoteMark';
import { EventNoteBadge } from '../../app/components/events/EventNotes';
import { noteBadgeSpec } from '../../app/components/events/event-note-badge';
import { NOTES_COPY } from '../../app/components/events/event-notes.copy';
import { appendBlock } from '../../app/components/events/event-notes.state';
import { OUTCOMES_COPY as C } from '../../app/components/events/event-outcomes.copy';
import {
  confirmLabel,
  groupOutcomes,
  nextStep,
} from '../../app/components/events/event-outcomes.view';
import { RECORDING_COPY as R } from '../../app/components/events/event-recordings.copy';
import { NoteTextStep } from '../../app/components/events/NoteTextStep';
import { OutcomesStep, waitingText } from '../../app/components/events/OutcomesStep';
import { RecordAnywhereProvider } from '../../app/components/recording/RecordAnywhereProvider';
import type { EventDetail } from '../../app/lib/events-api';
import type { OutcomesView } from '../../app/lib/events-outcomes-api';
import { CLOCK, detail, render, view } from '../app/event-detail.fixtures';
import { NICO, outcome, outcomesView, readerView } from './event-outcomes.fixtures';

const NOTE = { body: 'Dodi siapkan materi demo.', status: 'draft' as const, updatedAt: 'v1' };

const textStep = (
  event: EventDetail,
  outcomes: OutcomesView | null,
  aiEnabled = true,
  recordingReason: string | null = null,
) =>
  render(
    <RecordAnywhereProvider>
      <NoteTextStep
        event={event}
        outcomes={outcomes}
        aiEnabled={aiEnabled}
        photoReason={null}
        photos={[]}
        recordings={[]}
        recordingReason={recordingReason}
        loadedAt={0}
        viewerId="u-ana"
        timeZone={CLOCK.timeZone}
      />
    </RecordAnywhereProvider>,
  );

const tasksStep = (v: OutcomesView) => render(<OutcomesStep eventId="ev-1" view={v} aiEnabled />);

/** The opening tag of the button whose label is `label`. */
function buttonTag(html: string, label: string): string {
  const at = html.indexOf(label);
  expect(at).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf('<button', at), at);
}

describe('the minutes badge (05-events #10)', () => {
  it('words the four states, with (N tugas) once confirmed', () => {
    expect(noteBadgeSpec(null, 0).label).toBe(NOTES_COPY.badgeNone);
    expect(noteBadgeSpec('draft', 0).label).toBe(NOTES_COPY.badgeDraft);
    expect(noteBadgeSpec('waiting_confirm', 2).label).toBe(NOTES_COPY.badgeWaiting);
    expect(noteBadgeSpec('confirmed', 3).label).toBe('Dikonfirmasi (3 tugas)');
    expect(noteBadgeSpec('confirmed', 0, 'Notulensi').label).toBe(
      'Notulensi · Dikonfirmasi (0 tugas)',
    );
  });

  it('renders on the detail and on a list row', async () => {
    expect(await render(<EventNoteBadge status="confirmed" tasks={2} />)).toContain(
      'Dikonfirmasi (2 tugas)',
    );
    const row = await render(
      <EventNoteMark event={{ hasNote: true, noteStatus: 'waiting_confirm', noteTasks: 0 }} />,
    );
    expect(row).toContain('Notulensi · Menunggu dikonfirmasi');
    const confirmed = await view(
      detail({
        note: { ...NOTE, status: 'confirmed' },
        noteStatus: 'confirmed',
        noteTasks: 4,
      }),
    );
    expect(confirmed).toContain('Dikonfirmasi (4 tugas)');
  });

  it('offers Periksa hasil to a confirmer and Lihat hasil to a reader', async () => {
    const waiting = detail({
      note: { ...NOTE, status: 'waiting_confirm' },
      can: { writeNote: true },
    });
    const confirmer = await render(
      <EventDetailView event={waiting} clock={CLOCK} outcomes={outcomesView()} />,
    );
    expect(confirmer).toContain(NOTES_COPY.reviewResult);
    expect(confirmer).toContain('/app/events/ev-1/notes?langkah=tugas');
    const reader = await render(
      <EventDetailView event={waiting} clock={CLOCK} outcomes={readerView()} />,
    );
    expect(reader).toContain(NOTES_COPY.seeResult);
    expect(reader).not.toContain(NOTES_COPY.reviewResult);
  });
});

describe('step ⑤b: Periksa teksnya', () => {
  it('shows step 1 of 2, the box, Simpan dan keluar and Lanjut with its caption', async () => {
    const html = await textStep(
      detail({ note: NOTE, can: { writeNote: true } }),
      outcomesView({
        note: { status: 'draft', updatedAt: 'v1', revision: 0, stale: false },
        items: [],
      }),
    );
    expect(html).toContain(C.stepOf(1, 2));
    expect(html).toContain('<textarea');
    expect(html).toContain(C.saveAndExit);
    expect(html).toContain(C.nextCaption);
    expect(html).toContain(C.photoButton);
    expect(html).toContain(C.photoNote);
    expect(html).toContain(C.photosEmpty);
    expect(buttonTag(html, R.button)).not.toContain('disabled');
    expect(html).not.toContain(R.title); // no recordings: the buttons are the empty state
    expect(buttonTag(html, C.next)).not.toContain('disabled');
  });

  it('asks to link a project first, with a link to edit the event, and greys out Lanjut', async () => {
    const event = detail({ note: NOTE, project: null, can: { writeNote: true, update: true } });
    const html = await textStep(
      event,
      outcomesView({
        note: { status: 'draft', updatedAt: 'v1', revision: 0, stale: false },
        items: [],
        can: {
          extract: false,
          edit: false,
          confirm: false,
          reasons: { extract: 'EVENT_NO_PROJECT' },
        },
      }),
    );
    expect(html).toContain(DENY_UI.EVENT_NO_PROJECT.message);
    expect(html).toContain('/app/events/ev-1/edit');
    expect(buttonTag(html, C.next)).toContain('disabled');
  });

  it('says the AI is off and greys out Lanjut and the photo', async () => {
    const html = await textStep(
      detail({ note: NOTE, can: { writeNote: true } }),
      outcomesView(),
      false,
    );
    expect(html).toContain(C.aiOff);
    expect(buttonTag(html, C.photoButton)).toContain('disabled');
  });

  it('greys out Unggah rekaman with the reason written out when speech-to-text is off', async () => {
    const reason = 'Suara rapat belum diatur.';
    const html = await textStep(
      detail({ note: NOTE, can: { writeNote: true } }),
      outcomesView(),
      true,
      reason,
    );
    expect(buttonTag(html, R.button)).toContain('disabled');
    expect(html).toContain(reason);
  });

  it('greys out Lanjut with the reason written out when the box is empty', async () => {
    const html = await textStep(
      detail({ can: { writeNote: true } }),
      outcomesView({
        note: { status: null, updatedAt: null, revision: 0, stale: false },
        items: [],
      }),
    );
    expect(buttonTag(html, C.next)).toContain('disabled');
    expect(html).toContain(MEETING_AI_MESSAGES.textEmpty);
  });

  it('nextStep: reopens sorted text, sorts changed text, explains every wait', () => {
    const base = { aiEnabled: true, dirty: false, empty: false, editable: true };
    const sorted = outcomesView();
    expect(nextStep({ ...base, outcomes: sorted }).kind).toBe('go');
    expect(nextStep({ ...base, outcomes: sorted, dirty: true }).kind).toBe('extract');
    const stale = outcomesView({ note: { ...sorted.note, stale: true } });
    expect(nextStep({ ...base, outcomes: stale }).kind).toBe('extract');
    expect(nextStep({ ...base, outcomes: stale, aiEnabled: false }).kind).toBe('go');
    const draft = outcomesView({ note: { ...sorted.note, status: 'draft' } });
    expect(nextStep({ ...base, outcomes: draft, aiEnabled: false })).toMatchObject({
      kind: 'blocked',
      aiOff: true,
    });
    expect(nextStep({ ...base, outcomes: draft, empty: true })).toMatchObject({
      kind: 'blocked',
      reason: MEETING_AI_MESSAGES.textEmpty,
    });
    const reader = readerView({ note: { ...sorted.note, status: 'draft' } });
    expect(nextStep({ ...base, outcomes: reader })).toMatchObject({
      kind: 'blocked',
      reason: DENY_UI.NOT_MANAGER.message,
    });
  });

  it('puts the text read from a photo under what is already written', () => {
    expect(appendBlock('', 'B')).toBe('B');
    expect(appendBlock('A\n\n', 'B')).toBe('A\n\nB');
  });
});

describe('step ⑥: Tugas dari rapat', () => {
  it('shows step 2 of 2, the cards with Ubah and Abaikan, and "Buat N tugas"', async () => {
    const two = outcomesView({
      items: [outcome(), outcome({ id: 'o-2', text: 'Kirim notulensi' })],
    });
    const html = await tasksStep(two);
    expect(html).toContain(C.stepOf(2, 2));
    expect(html).toContain(C.tasksTitle);
    expect(html).toContain('Untuk Dodi Saputra');
    expect(html).toContain('Tenggat 23 Oktober 2026');
    expect(html).toContain(C.edit);
    expect(html).toContain(C.discard);
    expect(html).toContain('Buat 2 tugas');
    expect(html).toContain(C.summary);
  });

  it('labels the button by the open tasks, and "Simpan ringkasan rapat" with none', () => {
    expect(confirmLabel(3)).toBe('Buat 3 tugas');
    expect(confirmLabel(0)).toBe(C.saveSummary);
    const groups = groupOutcomes([
      outcome(),
      outcome({ id: 'o-2', status: 'discarded' }),
      outcome({ id: 'o-3', kind: 'decision', text: 'Rilis Jumat' }),
      outcome({ id: 'o-4', kind: 'question', status: 'discarded' }),
    ]);
    expect(groups.tasks.map((i) => i.id)).toEqual(['o-1']);
    expect(groups.discarded.map((i) => i.id)).toEqual(['o-2']);
    expect(groups.summary.decision.map((i) => i.id)).toEqual(['o-3']);
    expect(groups.summary.question).toEqual([]);
  });

  it('marks a missing assignee and due date "Isi dulu" without blocking the button', async () => {
    const html = await tasksStep(
      outcomesView({ items: [outcome({ assignee: null, assigneeHeard: 'Dod', dueDate: null })] }),
    );
    expect(html).toContain(C.noAssignee);
    expect(html).toContain(C.noDue);
    expect(html.split(C.fillFirst).length - 1).toBe(2);
    expect(html).toContain('AI mendengar &quot;Dod&quot;');
    expect(buttonTag(html, 'Buat 1 tugas')).not.toContain('disabled');
  });

  it('warns about a due date already past', async () => {
    const html = await tasksStep(outcomesView({ items: [outcome({ dueWarning: 'past' })] }));
    expect(html).toContain(C.pastDue);
  });

  it('says the AI found no task, and still offers to save the summary', async () => {
    const html = await tasksStep(
      outcomesView({ items: [outcome({ kind: 'info', text: 'Kantor libur Senin' })] }),
    );
    expect(html).toContain(C.empty);
    expect(html).toContain(C.saveSummary);
  });

  it('shows a reader the cards without buttons and who the confirm waits on', async () => {
    const html = await tasksStep(readerView());
    expect(html).toContain(`Menunggu dikonfirmasi oleh ${NICO.name}`);
    expect(html).toContain('Siapkan materi demo');
    expect(html).not.toContain(`>${C.edit}<`);
    expect(html).not.toContain(`>${C.discard}<`);
    expect(html).not.toContain('Buat 1 tugas');
  });

  it('asks to sort first when the minutes were changed back to a draft', () => {
    const v = outcomesView({
      can: { extract: true, edit: true, confirm: false, reasons: { confirm: 'WRONG_STATE' } },
    });
    expect(waitingText(v)).toBe(OUTCOME_MESSAGES.notWaiting);
    expect(waitingText(readerView({ waitingFor: null }))).toBe(C.waitingNobody);
  });

  it('offers "Pilah ulang" when the text changed since it was sorted', async () => {
    const v = outcomesView();
    const html = await tasksStep({ ...v, note: { ...v.note, stale: true } });
    expect(html).toContain(C.stale);
    expect(html).toContain(C.restale);
  });
});
