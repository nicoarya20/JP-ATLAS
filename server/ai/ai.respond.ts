/**
 * Maps a meeting AI failure (or a rate limit) to the HTTP status and `{ error, code }` body the
 * routes answer with, in the style of `app-tasks.draft.ts`. Pure: no logging here; the services
 * already log provider failures through `logProviderFailure`.
 */
import type { AiQuotaError } from './ai.quota';
import { MEETING_AI_CODES, MEETING_AI_MESSAGES, type MeetingAiCode } from './meeting.limits';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_UNPROCESSABLE = 422;
const HTTP_RATE_LIMITED = 429;
const HTTP_BAD_GATEWAY = 502;
const HTTP_UNAVAILABLE = 503;

/** Every failure a meeting AI service may report. */
export type MeetingAiFailure = 'disabled' | 'unavailable' | 'unreadable' | 'empty' | 'too_long';

export type AiErrorBody = { error: string; code: MeetingAiCode; retryAfterSeconds?: number };

/** What a route passes to `status(http, body)`; `headers` go to `set.headers` when present. */
export type AiErrorResponse = {
  http: number;
  body: AiErrorBody;
  headers?: Record<string, string>;
};

const TABLE: Record<MeetingAiFailure, { http: number; code: MeetingAiCode; error: string }> = {
  disabled: {
    http: HTTP_UNAVAILABLE,
    code: MEETING_AI_CODES.disabled,
    error: MEETING_AI_MESSAGES.disabled,
  },
  unavailable: {
    http: HTTP_BAD_GATEWAY,
    code: MEETING_AI_CODES.unavailable,
    error: MEETING_AI_MESSAGES.unavailable,
  },
  unreadable: {
    http: HTTP_UNPROCESSABLE,
    code: MEETING_AI_CODES.unreadable,
    error: MEETING_AI_MESSAGES.unreadable,
  },
  empty: {
    http: HTTP_BAD_REQUEST,
    code: MEETING_AI_CODES.textEmpty,
    error: MEETING_AI_MESSAGES.textEmpty,
  },
  too_long: {
    http: HTTP_BAD_REQUEST,
    code: MEETING_AI_CODES.textTooLong,
    error: MEETING_AI_MESSAGES.textTooLong,
  },
};

/** The HTTP answer for a failed meeting AI call. */
export function aiFailureResponse(reason: MeetingAiFailure): AiErrorResponse {
  const { http, code, error } = TABLE[reason];
  return { http, body: { error, code } };
}

/** The 429 answer, with `Retry-After`, for a caller over the meeting AI limit. */
export function aiRateLimitedResponse(retryAfterSeconds: number): AiErrorResponse {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
  return {
    http: HTTP_RATE_LIMITED,
    body: {
      error: MEETING_AI_MESSAGES.rateLimited(seconds),
      code: MEETING_AI_CODES.rateLimited,
      retryAfterSeconds: seconds,
    },
    headers: { 'retry-after': String(seconds) },
  };
}

/** Machine code of the daily AI quota refusal. */
export const AI_QUOTA_CODE = 'AI_QUOTA_EXCEEDED';

/** The 403 answer when a call is over a daily AI limit; `resetAt` is the next local midnight (ISO). */
export function aiQuotaResponse(err: AiQuotaError): {
  http: typeof HTTP_FORBIDDEN;
  body: { error: string; code: typeof AI_QUOTA_CODE; resetAt: string };
} {
  return {
    http: HTTP_FORBIDDEN,
    body: {
      error: 'Kuota AI hari ini habis, coba lagi besok',
      code: AI_QUOTA_CODE,
      resetAt: err.resetAt.toISOString(),
    },
  };
}
