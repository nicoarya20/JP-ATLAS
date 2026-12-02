/** English copy of the speaker-separation slot on /dev/ai; must mirror aiSpeakers.id.ts key for key. */

import type { aiSpeakersId } from './aiSpeakers.id';
import type { Messages } from './types';

export const aiSpeakersEn = {
  featureLabel: 'Speaker separation',
  about:
    'Speaker separation transcribes a recording and marks who is speaking (Speaker 1, 2, 3). This slot only uses AssemblyAI and has no fallback from .env: when it is empty, the feature is off.',
  adapterHint: 'Always AssemblyAI for speaker separation.',
  slot: {
    disabledHint: 'When turned off, speaker separation is off until the slot is turned on again.',
    removeBody:
      'Speaker separation will be off until an AssemblyAI slot is saved again. The stored key is deleted permanently too.',
    removed: 'Slot deleted. Speaker separation is off until a slot is saved again.',
  },
  timeoutHint: 'Time limit of each request to AssemblyAI; at most 300 seconds.',
  sample: {
    title: 'Test a recording',
    description:
      'Upload one recording (e.g. a podcast) to see how the speakers are separated. The recording is sent to AssemblyAI and not stored in this app.',
    needsSlot: 'Save the slot with an active key first, then test a recording here.',
    fileLabel: 'Recording file',
    filePlaceholder: 'Choose an audio file',
    fileHint: (mb: number) => `MP3, M4A, WAV, WebM, OGG or FLAC, up to ${mb} MB.`,
    run: 'Separate speakers',
    running: 'Long recordings can take a few minutes. Keep this panel open.',
    summary: (speakers: number, duration: string) =>
      `${speakers} ${speakers === 1 ? 'speaker' : 'speakers'} · length ${duration}`,
    speaker: (n: number) => `Speaker ${n}`,
    empty: 'No speech was detected in this recording.',
    resultLabel: 'Speaker separation result',
    successToast: (speakers: number) =>
      `Done: ${speakers} ${speakers === 1 ? 'speaker' : 'speakers'} detected.`,
  },
  errors: {
    title: 'Recording test failed',
    fileRequired: 'Choose a recording file first.',
    tooLarge: (mb: number) => `The recording is too large. Choose a file under ${mb} MB.`,
    badType: 'This file type is not supported. Use MP3, M4A, WAV, WebM, OGG or FLAC.',
    notConfigured: 'Speaker separation is not set up. Save an AssemblyAI slot with a key first.',
    rateLimited: 'Too many tests. Wait a minute, then try again.',
    sampleTimeout:
      'The recording took too long to process for a test. Try a file of 15 minutes or less.',
    providerSaid: (text: string) => `AssemblyAI says: ${text}`,
  },
  failure: {
    timeout: 'AssemblyAI did not finish in time. Try a shorter recording.',
    network: 'AssemblyAI could not be reached. Check the base URL and the server network.',
    rate_limited: 'AssemblyAI is limiting requests. Wait a moment, then try again.',
    auth: 'AssemblyAI rejected the key. Check the key in this slot.',
    not_found: 'The AssemblyAI address was not found. Check the base URL.',
    unsupported: 'The model does not support this request. Check the model name.',
    http_client: 'AssemblyAI refused the request. Check the model and the file.',
    http_server: 'AssemblyAI is having problems. Try again later.',
    bad_response: 'AssemblyAI could not process this recording. Try another file.',
    truncated: 'The AssemblyAI answer was cut off. Try again.',
    too_large: 'The file is too large for AssemblyAI. Choose a smaller file.',
    breaker_open: 'The provider is paused for a moment. Try again shortly.',
    unexpected: 'Something unexpected went wrong. Try again.',
  },
} satisfies Messages<typeof aiSpeakersId>;
