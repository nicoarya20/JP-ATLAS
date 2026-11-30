/** Shared fixtures of the meeting notes step tests (05-events ⑤b ⑥ ⑦): outcomes and the review view. */
import type { OutcomesView, OutcomeView } from '../../app/lib/events-outcomes-api';

export const NICO = { id: 'u-nico', name: 'Nico Pratama' }; // test-only
export const DODI = { id: 'u-dodi', name: 'Dodi Saputra' }; // test-only

export function outcome(over: Partial<OutcomeView> = {}): OutcomeView {
  return {
    id: 'o-1',
    kind: 'task',
    position: 0,
    text: 'Siapkan materi demo',
    evidenceQuote: 'Dodi siapkan materi demo sebelum Jumat.',
    assignee: DODI,
    assigneeHeard: null,
    dueDate: '2026-10-23',
    dueWarning: null,
    status: 'draft',
    taskId: null,
    confirmedAt: null,
    ...over,
  };
}

export function outcomesView(over: Partial<OutcomesView> = {}): OutcomesView {
  return {
    note: {
      status: 'waiting_confirm',
      updatedAt: '2026-10-20T02:00:00.000Z',
      revision: 3,
      stale: false,
    },
    items: [outcome()],
    createdTasks: [],
    createdTaskCount: 0,
    assignees: [NICO, DODI],
    waitingFor: NICO,
    can: { extract: true, edit: true, confirm: true, reasons: {} },
    ...over,
  };
}

/** The view a Member who may not confirm reads. */
export const readerView = (over: Partial<OutcomesView> = {}) =>
  outcomesView({
    can: {
      extract: false,
      edit: false,
      confirm: false,
      reasons: { extract: 'NOT_MANAGER', edit: 'NOT_MANAGER', confirm: 'NOT_MANAGER' },
    },
    ...over,
  });
