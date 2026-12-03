/** English copy of the meeting minutes export; must mirror eventMinutes.id.ts key for key. */

import type { eventMinutesId } from './eventMinutes.id';
import type { Messages } from './types';

export const eventMinutesEn: Messages<typeof eventMinutesId> = {
  meta: { title: 'Print minutes' },
  exportButton: 'Export PDF',
  exportBlocked: {
    confirmOutcomes: 'Confirm the meeting outcomes first',
    waitingConfirm: 'Waiting for the event creator or the project manager to confirm',
    markFinal: 'Mark the minutes as final first',
  },
  modalTitle: 'Export minutes as PDF',
  modalIntro:
    'The preview opens in a new tab. Choose "Print / Save PDF", then pick "Save as PDF" in the print dialog.',
  includeTranscript: 'Include the recording transcript',
  includeTranscriptHint: 'With speaker labels when available.',
  includePhotos: 'Include meeting photos',
  openPreview: 'Open preview',
  notConfirmed:
    'The minutes can be exported once the meeting outcomes are confirmed. Confirm the meeting outcomes first, then try again.',
  notFinal:
    'The minutes can be exported once they are marked as final. Mark the minutes as final first, then try again.',
  toolbar: { print: 'Print / Save PDF', back: 'Back' },
  doc: {
    kicker: 'Meeting minutes',
    project: 'Project',
    date: 'Date',
    time: 'Time',
    place: 'Place',
    organiser: 'Organiser',
    attendees: 'Attendees',
    summary: 'Summary and notes',
    summaryEmpty: 'No written notes.',
    decisions: 'Decisions',
    information: 'Information',
    questions: 'Open questions',
    empty: 'None.',
    tasks: 'Follow-up',
    tasksEmpty: 'No tasks came out of this meeting.',
    tasksHidden: (n: number) =>
      `${n} ${n === 1 ? 'task was' : 'tasks were'} created from this meeting. Only project members can see the details.`,
    colTask: 'Task',
    colAssignee: 'Assignee',
    colDue: 'Due date',
    colStatus: 'Current status',
    appendixTranscript: 'Appendix: recording transcript',
    transcriptEmpty: 'No recording has finished transcribing yet.',
    recordingHeading: (n: number, when: string) => `Recording ${n} · ${when}`,
    appendixPhotos: 'Appendix: meeting photos',
    photosEmpty: 'No meeting photos are stored.',
    photoAlt: (n: number) => `Meeting photo ${n}`,
    footer: (name: string, date: string) =>
      `Prepared with AI assistance, reviewed by ${name} on ${date}`,
    unknownReviewer: 'an unknown reviewer',
    footerUnreviewed: 'Prepared with AI assistance',
    pageOf: { page: 'Page ', of: ' of ' },
  },
};
