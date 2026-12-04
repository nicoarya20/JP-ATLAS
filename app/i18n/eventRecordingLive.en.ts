/** English copy of "Record meeting", speaker labels, renaming and playback; must mirror eventRecordingLive.id.ts key for key. */

import type { eventRecordingLiveId } from './eventRecordingLive.id';
import type { Messages } from './types';

export const eventRecordingLiveEn = {
  button: 'Record meeting',
  title: 'Record meeting',
  close: 'Close',
  consent: {
    body: "The meeting is recorded from this device's microphone and sent to a speech-to-text service. The text appears after the meeting ends.",
    tick: 'Participants have been told this meeting is recorded',
    hint: 'Tick this before you start recording.',
    start: 'Start recording',
  },
  permission: {
    asking: 'Allow microphone access in the browser to start recording.',
    denied:
      "Microphone access was denied. Allow the microphone for this site in the browser's settings, then try again.",
    unsupported: 'This browser cannot record sound. Use a recent Chrome, Edge, Firefox or Safari.',
    retry: 'Try again',
  },
  recording: {
    live: 'Recording',
    unsent: (n: number) => `${n} parts not sent yet`,
    allSent: 'All parts sent',
    keepOpen: 'Keep this page open and the screen on until the meeting ends.',
    stop: 'Finish recording',
    cancel: 'Discard',
    maxReached: 'Recording stopped by itself after 3 hours.',
    pause: 'Pause',
    resume: 'Resume',
    paused: 'Paused',
    minimize: 'Minimize',
    keepTab: 'You can switch menus; keep this tab open until the meeting ends.',
  },
  wakeLock: {
    unsupported:
      'This device cannot keep the screen on. Set the screen not to turn off during the meeting, or recording may stop.',
    hidden:
      'This tab was hidden for a while. Some phones stop recording while the tab is not visible; check the recording time.',
  },
  stopConfirm: {
    title: 'Finish recording?',
    body: 'Recording stops and the recording is turned into text. A finished recording cannot be continued.',
    confirm: 'Finish recording',
  },
  cancelConfirm: {
    title: 'Discard this recording?',
    body: 'This meeting recording will be deleted permanently, including the parts already sent.',
    confirm: 'Delete recording',
  },
  cancelled: 'Recording discarded and deleted.',
  cancelFailed: 'Could not discard the recording. Try again.',
  sending: {
    title: 'Sending the rest of the recording…',
    body: (n: number) => `${n} parts to go. Do not close this page.`,
    halted: 'The server refused part of the recording, so it cannot be finished yet.',
    retry: 'Send again',
  },
  gaps: {
    title: 'Parts of the recording are missing',
    body: (pieces: number, parts: number) =>
      `${pieces} text pieces and ${parts} audio parts did not reach the server and are not stored on this device.`,
    finish: 'Finish without them',
    confirmTitle: 'Finish without the missing parts?',
    confirmBody:
      'The text and the recording will have gaps where parts are missing. Those parts cannot be sent again.',
    confirm: 'Finish',
  },
  processing: {
    title: 'The recording is being turned into text',
    body: 'The text is added to the minutes when it is ready. You may close this window.',
  },
  resume: {
    title: 'A recording was not finished',
    body: (n: number) =>
      `${n} parts of an earlier recording were not sent. Send them now so that recording can be turned into text.`,
    send: 'Send and finish',
    discard: 'Discard recording',
  },
  orphan:
    'Your meeting recording from another tab or device is not finished. Finish it there, finish it here with what was already sent, or discard it to start a new recording.',
  orphanFinish: {
    button: 'Finish with what was sent',
    title: 'Finish with what was sent?',
    body: 'Only the parts that reached the server are turned into text. Parts still stored in the other tab or device are left out.',
    confirm: 'Finish',
  },
  skipRefused: {
    button: 'Finish without the refused part',
    title: 'Finish without the refused part?',
    body: 'The server refused one part of the recording; it will be deleted from this device. Its sound and text will be missing from the result.',
    confirm: 'Finish without that part',
  },
  failedTitle: 'Recording failed',
  separating: 'The text is ready; telling the speakers apart…',
  speakerDefault: 'Speaker',
  badges: {
    interrupted: 'Interrupted',
    separating: 'Separating speakers',
    speakersFailed: 'Speakers not separated',
  },
  showAll: 'Show all',
  showLess: 'Show less',
  player: 'Play recording',
  speakers: {
    open: 'Rename speakers',
    title: 'Speaker names',
    hint: 'Pick a participant or type a name. Leave it empty to use the default label.',
    nameLabel: (label: string) => `Name for ${label}`,
    play: (label: string) => `Play what ${label} said`,
    save: 'Save names',
    saved: 'Speaker names saved.',
    saveFailed: 'Could not save the speaker names',
    empty: 'Nothing was said in this recording.',
    loadFailed: 'Could not load what the speakers said. Try again.',
  },
  dock: {
    label: 'Meeting recording',
    expand: 'Open recording',
    openNotes: 'Open notes',
    sending: 'Sending…',
    halted: 'Sending stopped. Open the recording to fix it.',
    skip: 'Skip the refused part',
  },
  busyElsewhere: (title: string) => `Recording in "${title}"`,
  showRecording: 'Show recording',
  tabPrefix: '● Recording — ',
  leave: {
    title: 'Recording is still running',
    body: 'The recording stops and is sent now, then turned into text. A finished recording cannot be continued.',
    bodySignOut:
      'The recording stops and is sent before you sign out. A finished recording cannot be continued.',
    confirm: 'Stop and send',
    cancel: 'Keep recording',
  },
  finished: {
    message: 'Recording finished, transcription in progress.',
    open: 'Open notes',
  },
  ready: (title: string) => `Meeting transcript for "${title}" is ready.`,
  readyFailed: (title: string) => `The transcript for "${title}" could not be made.`,
} satisfies Messages<typeof eventRecordingLiveId>;
