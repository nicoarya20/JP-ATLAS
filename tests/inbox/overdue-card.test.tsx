/** The "Terlambat" Inbox card (H-C10): its due line, three actions next to the link, and the "Geser tenggat" checks. */
import { describe, expect, it } from 'bun:test';
import { InboxCard } from '../../app/components/inbox/InboxCard';
import { OverdueRescheduleForm } from '../../app/components/inbox/OverdueRescheduleForm';
import { OVERDUE_COPY } from '../../app/components/inbox/overdue.copy';
import {
  clockToday,
  isOverdueCard,
  overdueLine,
  rescheduleProblems,
} from '../../app/components/inbox/overdue.view';
import { overdueTarget } from '../../app/components/inbox/useOverdueActions';
import type { InboxItem } from '../../app/lib/inbox-api';
import { cardButton, cardSentence } from '../../server/notification/notification.catalog';
import { renderUi } from '../support/render-ui';
import { anchors } from '../ui/project-fixtures';
import { CLOCK, taskCard } from './inbox-fixtures';

// CLOCK is 20 Oct 2026, 10.00 in Jakarta.
const overdue = (over: Partial<InboxItem> = {}): InboxItem =>
  taskCard({
    kind: 'task_overdue',
    actor: null,
    payload: {
      title: 'Tulis spesifikasi API',
      number: 14,
      projectName: 'Proyek Atlas',
      dueDate: '2026-10-17',
    },
    sentence: cardSentence('task_overdue', { number: 14 }),
    button: cardButton('task_overdue'),
    ...over,
  });

const buttons = (html: string) =>
  [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) =>
    (m[1] ?? '').replace(/<[^>]*>/g, '').trim(),
  );

describe('the overdue card', () => {
  it('says the task is late, by how much, and offers the three actions plus the link', async () => {
    const html = await renderUi(<InboxCard item={overdue()} clock={CLOCK} onOpen={() => {}} />);
    expect(html).toContain('#14 sudah lewat tenggat');
    expect(html).toContain('Tenggat 17 Okt 2026 · terlambat 3 hari');
    expect(buttons(html)).toEqual([
      OVERDUE_COPY.complete,
      OVERDUE_COPY.reschedule,
      OVERDUE_COPY.help,
    ]);
    expect(anchors(html).map((a) => [a.href, a.text])).toEqual([['/app/tasks/14', 'Lihat tugas']]);
  });

  it('keeps other cards to their one link', async () => {
    const html = await renderUi(<InboxCard item={taskCard()} clock={CLOCK} onOpen={() => {}} />);
    expect(buttons(html)).toEqual([]);
    expect(isOverdueCard(taskCard())).toBe(false);
  });

  it('drops the due line when the payload has no usable date', () => {
    expect(overdueLine(overdue({ payload: { number: 14 } }), CLOCK)).toBeNull();
    expect(overdueLine(overdue({ payload: { number: 14, dueDate: 'kemarin' } }), CLOCK)).toBeNull();
  });

  it('calls the task routes by the task id, not by a number that could be missing', () => {
    expect(overdueTarget(overdue())).toEqual({ ref: 't-14', number: 14 });
  });
});

describe('Geser tenggat', () => {
  const today = clockToday(CLOCK);

  it('takes today in the team zone from the loader clock', () => {
    expect(today).toBe('2026-10-20');
  });

  it('needs a date from today on and a reason of three characters', () => {
    expect(rescheduleProblems({ dueDate: null, reason: '' }, today)).toEqual({
      dueDate: OVERDUE_COPY.dueRequired,
      reason: OVERDUE_COPY.reasonRequired,
    });
    expect(rescheduleProblems({ dueDate: '2026-10-19', reason: 'ok' }, today)).toEqual({
      dueDate: OVERDUE_COPY.dueInPast,
      reason: OVERDUE_COPY.reasonRequired,
    });
    expect(rescheduleProblems({ dueDate: '2026-10-20', reason: '  Data klien  ' }, today)).toEqual({
      dueDate: null,
      reason: null,
    });
  });

  it('writes the reason as a comment that names the new date', () => {
    expect(OVERDUE_COPY.reasonComment('30 Okt 2026', 'Menunggu data klien')).toBe(
      'Tenggat digeser ke 30 Okt 2026. Alasan: Menunggu data klien',
    );
  });

  it('renders the date and reason fields with a named save button', async () => {
    const html = await renderUi(
      <OverdueRescheduleForm today={today} onSubmit={async () => true} onClose={() => {}} />,
    );
    expect(html).toContain(OVERDUE_COPY.newDue);
    expect(html).toContain(OVERDUE_COPY.reason);
    expect(buttons(html)).toEqual(['Batal', OVERDUE_COPY.rescheduleConfirm]);
  });

  it('tells the requester whether a manager was reached', () => {
    expect(OVERDUE_COPY.helpDone(2)).toBe('Permintaan bantuan terkirim ke pengelola proyek.');
    expect(OVERDUE_COPY.helpDone(0)).toContain('Belum ada pengelola lain');
  });
});
