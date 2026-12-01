/**
 * Fixed limits, error codes and Indonesian messages of the meeting AI (photo of the minutes → text,
 * minutes → outcomes; 05-events #8 #9 #18). Pure: no env reads, so the UI can import the limits and
 * the messages. Provider settings (key, model) still come from `ai.config.ts` at call time.
 */
import { EVENT_NOTE_BODY_MAX } from '../event/events.dto';

/** A photo and a full set of minutes take longer than a short story; still under the 60 s ceiling. */
export const MEETING_AI_TIMEOUT_MS = 45_000;
/** Sorting out ~100.000 characters of minutes (~30k input tokens) needs the full 60 s chat ceiling (`MAX_AI_TIMEOUT_MS`). */
export const MEETING_OUTCOMES_TIMEOUT_MS = 60_000;
export const MEETING_PHOTO_MAX_TOKENS = 3000;
export const MEETING_OUTCOMES_MAX_TOKENS = 4000;

/** Longest text read from one photo; a longer answer is cut, not rejected. */
export const MEETING_PHOTO_TEXT_MAX = 8000;
/** Longest minutes sent to the outcome sorter: the same ceiling as a saved note body. */
export const MEETING_NOTE_TEXT_MAX = EVENT_NOTE_BODY_MAX;
/** Longest event title put in a prompt (context only). */
export const MEETING_TITLE_MAX = 200;

/** Most outcomes one set of minutes may yield; a model answer with more is treated as broken, not cut. */
export const MEETING_OUTCOMES_MAX = 30;
/** A task outcome becomes a task title, so it shares the task title length. */
export const MEETING_OUTCOME_TASK_TEXT_MAX = 200;
export const MEETING_OUTCOME_TEXT_MAX = 500;
export const MEETING_EVIDENCE_MAX = 300;
export const MEETING_ASSIGNEE_HEARD_MAX = 80;
/** Most people (participants and project members) offered to the model as refs. */
export const MEETING_PEOPLE_MAX = 200;

/** Per-user cap on meeting AI calls (photo and outcomes share it): each call costs money. */
export const MEETING_AI_RATE_MAX = 6;
export const MEETING_AI_RATE_WINDOW_MS = 60_000;

/** Error codes the meeting AI routes answer with. */
export const MEETING_AI_CODES = {
  disabled: 'AI_DISABLED',
  unavailable: 'AI_UNAVAILABLE',
  unreadable: 'PHOTO_UNREADABLE',
  rateLimited: 'RATE_LIMITED',
  textEmpty: 'TEXT_EMPTY',
  textTooLong: 'TEXT_TOO_LONG',
} as const;
export type MeetingAiCode = (typeof MEETING_AI_CODES)[keyof typeof MEETING_AI_CODES];

/** Messages the screens show as is; each one says what the user can do instead. */
export const MEETING_AI_MESSAGES = {
  disabled: 'Fitur AI belum aktif. Notulensi ketik tetap bisa disimpan.',
  unavailable: 'AI sedang tidak bisa dipakai. Coba lagi sebentar lagi, atau ketik notulensinya.',
  unreadable: 'Tulisan di foto tidak terbaca. Coba foto lebih dekat dan terang, atau ketik saja.',
  rateLimited: (seconds: number) => `Terlalu sering memakai AI. Coba lagi dalam ${seconds} detik.`,
  textEmpty: 'Tulis atau tambahkan notulensi dulu, baru bisa dipilah.',
  textTooLong: `Notulensi paling panjang ${MEETING_NOTE_TEXT_MAX.toLocaleString('id-ID')} karakter untuk dipilah.`,
  /** Shown while a photo is read or the minutes are sorted. */
  waitHint: 'Ini bisa sampai 1 menit.',
} as const;
