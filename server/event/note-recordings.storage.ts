/** Raw meeting recordings: limits, audio type sniffing from magic bytes, and the storage key. */
import { speakersStuckMs } from './note-speakers.format';

const BYTES_PER_MB = 1024 * 1024;
/** Largest recording an upload (and the speaker-separation sample) accepts, in MB; the one place this number lives. */
export const NOTE_AUDIO_MAX_MB = 50;
export const NOTE_AUDIO_MAX_BYTES = NOTE_AUDIO_MAX_MB * BYTES_PER_MB;
/**
 * Largest file the plain-text provider (Groq, `meeting_audio`) takes: its free tier refuses more
 * ("25 MB (free tier), 100MB (dev tier)"). Bigger uploads go to AssemblyAI (`meeting_speakers`) alone.
 */
export const GROQ_MAX_AUDIO_MB = 25;
export const GROQ_MAX_AUDIO_BYTES = GROQ_MAX_AUDIO_MB * BYTES_PER_MB;
export const NOTE_AUDIO_MAX_PER_EVENT = 5;
/** A `pending` recording untouched this long is a transcription that died with its process (10 min). */
export const NOTE_AUDIO_STUCK_MS = 10 * 60_000;
/**
 * Slowest audio the size estimate assumes (32 kbit/s): a recording of `bytes` is taken to be at most
 * `bytes / this` seconds long, which is when its length is not yet known (the row is `pending`).
 */
const NOTE_AUDIO_MIN_BYTES_PER_SECOND = 4000;

/** Longest the audio of `bytes` can run, in seconds, at `NOTE_AUDIO_MIN_BYTES_PER_SECOND`. */
export const estimatedAudioSeconds = (bytes: number): number =>
  bytes / NOTE_AUDIO_MIN_BYTES_PER_SECOND;

/**
 * How long a `pending` upload may go untouched before it counts as dead. Uploads over Groq's limit
 * wait on AssemblyAI alone, whose wait scales with the audio (`speakersStuckMs`); the rest keep
 * `NOTE_AUDIO_STUCK_MS`. Live rows always use the short window.
 */
export const audioStuckMs = (row: { origin: string; byteSize: number }): number =>
  row.origin === 'upload' && row.byteSize > GROQ_MAX_AUDIO_BYTES
    ? speakersStuckMs(estimatedAudioSeconds(row.byteSize))
    : NOTE_AUDIO_STUCK_MS;

/** One background transcription may run this long; longer recordings need the provider's patience. */
export const NOTE_AUDIO_TIMEOUT_MS = 300_000;

export const NOTE_AUDIO_TYPES = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
} as const;
export type NoteAudioExt = keyof typeof NOTE_AUDIO_TYPES;

const ascii = (b: Uint8Array, at: number, s: string) =>
  b.length >= at + s.length && [...s].every((c, i) => b[at + i] === c.charCodeAt(0));

/** An MPEG audio frame header without ID3: sync bits set, no reserved version/layer/bitrate/rate. */
function isMp3Frame(b: Uint8Array): boolean {
  const [b0, b1, b2] = [b[0] ?? 0, b[1] ?? 0, b[2] ?? 0];
  return (
    b.length >= 3 &&
    b0 === 0xff &&
    (b1 & 0xe0) === 0xe0 &&
    ((b1 >> 3) & 3) !== 1 &&
    ((b1 >> 1) & 3) !== 0 &&
    ((b2 >> 4) & 0xf) !== 0xf &&
    ((b2 >> 2) & 3) !== 3
  );
}

/** Audio type from the first bytes (the client's content-type and file name are not trusted), or null. */
export function sniffAudio(b: Uint8Array): NoteAudioExt | null {
  if (ascii(b, 0, 'ID3') || isMp3Frame(b)) return 'mp3';
  if (ascii(b, 4, 'ftyp')) return 'm4a';
  if (ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE')) return 'wav';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  if (ascii(b, 0, 'OggS')) return 'ogg';
  if (ascii(b, 0, 'fLaC')) return 'flac';
  return null;
}

/** `events/<eventId>/<userId>/<random>.<ext>`: never derived from the uploaded file name. */
export const audioKey = (eventId: string, userId: string, ext: NoteAudioExt) =>
  `events/${eventId}/${userId}/${crypto.randomUUID()}.${ext}`;
