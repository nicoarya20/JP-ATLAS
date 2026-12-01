/**
 * Photo of the minutes → text (05-events #16 "Foto"). It writes nothing and stores nothing: it sends
 * the photo to the provider, validates the answer and returns the text for a person to check. Also
 * owns the per-user limiter shared by every meeting AI call. Logs carry ids, sizes, latency, tokens
 * and an outcome word only: never the photo, the text read from it or a provider message.
 */
import { logger } from '../logger';
import { RateLimiter } from '../rate-limit';
import { AiUnavailableError, type AiUsage, type ImageMediaType } from './ai.client';
import { logProviderFailure } from './ai.failure-log';
import { resolveAi } from './ai.resolve';
import { AiNotConfiguredError, runTool } from './ai.run';
import {
  MEETING_AI_RATE_MAX,
  MEETING_AI_RATE_WINDOW_MS,
  MEETING_AI_TIMEOUT_MS,
  MEETING_PHOTO_MAX_TOKENS,
  MEETING_PHOTO_TEXT_MAX,
} from './meeting.limits';
import {
  buildPhotoPrompt,
  LEGIBILITIES,
  type Legibility,
  PHOTO_TOOL,
} from './meeting-photo.prompt';
import { dropControl } from './task-draft.text';

const MS_PER_SECOND = 1000;

/** Per-user cap on meeting AI calls (photo and outcomes), in memory per process. Exported for tests. */
export const meetingAiLimiter = new RateLimiter({
  windowMs: MEETING_AI_RATE_WINDOW_MS,
  limit: MEETING_AI_RATE_MAX,
  excludePrefixes: [],
});

export type MeetingAiRate = { limited: false } | { limited: true; retryAfterSeconds: number };

/** Counts one meeting AI call for `userId`; callers check this before uploading or calling. */
export function checkMeetingAiRate(userId: string): MeetingAiRate {
  const r = meetingAiLimiter.check(`u:${userId}`);
  if (!r.limited) return { limited: false };
  logger.warn({ userId }, 'meeting ai rate limited');
  return {
    limited: true,
    retryAfterSeconds: Math.max(1, Math.ceil(r.retryAfterMs / MS_PER_SECOND)),
  };
}

/** Ids for the log line only; nothing here reaches the provider. */
export type MeetingAiLogContext = { userId?: string; eventId?: string };

export type TranscribeInput = { bytes: Uint8Array; mime: ImageMediaType; eventTitle: string };

export type TranscribeResult =
  | { ok: true; text: string; legibility: Exclude<Legibility, 'none'> }
  | { ok: false; reason: 'disabled' | 'unavailable' | 'unreadable' };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Trimmed text with runs of 3+ line breaks (blank lines included) collapsed to one blank line. */
export function normalizeTranscript(s: string): string {
  return dropControl(s)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MEETING_PHOTO_TEXT_MAX)
    .trim();
}

/** The validated answer, `'unreadable'` for no writing, or null when the answer has the wrong shape. */
export function parsePhotoOutput(
  raw: unknown,
): { text: string; legibility: Exclude<Legibility, 'none'> } | 'unreadable' | null {
  if (!isObj(raw) || typeof raw.text !== 'string') return null;
  const legibility = LEGIBILITIES.find((l) => l === raw.legibility);
  if (!legibility) return null;
  const text = normalizeTranscript(raw.text);
  if (legibility === 'none' || !text) return 'unreadable';
  return { text, legibility };
}

/** Reads the writing in a photo of the minutes; see `TranscribeResult` for the answers. */
export async function transcribePhoto(
  input: TranscribeInput,
  ctx: MeetingAiLogContext = {},
): Promise<TranscribeResult> {
  const cfg = await resolveAi('meeting_photo');
  if (!cfg) return { ok: false, reason: 'disabled' };

  const prompt = buildPhotoPrompt({
    base64: Buffer.from(input.bytes).toString('base64'),
    mime: input.mime,
    eventTitle: input.eventTitle,
  });
  const started = performance.now();
  const log = { ...ctx, bytes: input.bytes.byteLength, mime: input.mime };
  const latency = () => Math.round(performance.now() - started);
  const spent: { usage?: AiUsage } = {};
  try {
    const run = await runTool(
      { feature: 'meeting_photo', userId: ctx.userId ?? null, source: 'feature' },
      { ...prompt, tool: PHOTO_TOOL },
      { timeoutMs: MEETING_AI_TIMEOUT_MS, maxTokens: MEETING_PHOTO_MAX_TOKENS },
    );
    const answer = run.value;
    spent.usage = run.usage ?? undefined;
    const parsed = parsePhotoOutput(answer);
    const meta = { ...log, latencyMs: latency(), provider: cfg.provider, model: cfg.model };
    if (parsed === null) {
      logger.warn({ ...meta, ...spent.usage, outcome: 'bad_output' }, 'meeting photo unusable');
      return { ok: false, reason: 'unavailable' };
    }
    if (parsed === 'unreadable') {
      logger.info({ ...meta, ...spent.usage, outcome: 'unreadable' }, 'meeting photo unreadable');
      return { ok: false, reason: 'unreadable' };
    }
    logger.info(
      {
        ...meta,
        ...spent.usage,
        outcome: 'ok',
        legibility: parsed.legibility,
        length: parsed.text.length,
      },
      'meeting photo transcribed',
    );
    return { ok: true, ...parsed };
  } catch (e) {
    // The provider was removed between the availability check and the call.
    if (e instanceof AiNotConfiguredError) return { ok: false, reason: 'disabled' };
    if (!(e instanceof AiUnavailableError)) throw e;
    logProviderFailure(
      { ...log, latencyMs: latency(), ...spent.usage },
      e,
      cfg,
      'meeting photo provider unavailable',
    );
    return { ok: false, reason: 'unavailable' };
  }
}
