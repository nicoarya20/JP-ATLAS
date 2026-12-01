/**
 * Shared by the photo and recording services of the minutes: result types, event access checks
 * (who may see or add sources) and the per-user meeting AI limit.
 */
import { eq } from 'drizzle-orm';
import { canViewEvent, canWriteNote } from '../access/event.policy';
import type { Principal } from '../access/types';
import { aiRateLimitedResponse } from '../ai/ai.respond';
import { checkMeetingAiRate } from '../ai/meeting-photo.service';
import { db } from '../db';
import { eventNote } from '../db/schema';
import { PM_ERRORS, type PmCode } from '../pm/errors';
import type { EventRow } from './events.dto';
import { loadParticipantSummaries } from './events.participants';
import { loadEventRow, membershipFor, subjectOf } from './events.sql';
import { refuse } from './events.validate';

export type Failure = {
  ok: false;
  http: number;
  body: { error: string; code: string; [extra: string]: unknown };
  headers?: Record<string, string>;
};
export type Result<T> = { ok: true; value: T } | Failure;

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const pmFail = (code: PmCode, error?: string): Failure => {
  const { http, message } = PM_ERRORS[code];
  return { ok: false, http, body: { error: http < 500 && error ? error : message, code } };
};
export const raw = (http: number, code: string, error: string): Failure => ({
  ok: false,
  http,
  body: { error, code },
});

export type Access = {
  row: EventRow;
  principal: Principal;
  isGuest: boolean;
  membership: Awaited<ReturnType<typeof membershipFor>>;
};

export async function loadAccess(p: Principal, eventId: string): Promise<Access | null> {
  const row = await loadEventRow(eventId);
  if (!row) return null;
  const [guests, membership] = await Promise.all([
    loadParticipantSummaries(p.id, [eventId], db),
    membershipFor(p, row.projectId, db),
  ]);
  return { row, principal: p, isGuest: guests.get(eventId)?.isParticipant ?? false, membership };
}

export const subject = (a: Access) => subjectOf(a.row, a.isGuest);

/** Event + policy for reading sources; a hidden event answers the same 404 as a missing one. */
export async function forView(p: Principal, eventId: string): Promise<Result<Access>> {
  const a = await loadAccess(p, eventId);
  if (!a) return pmFail('NOT_FOUND');
  const d = canViewEvent(p, subject(a), a.membership);
  return d.ok ? ok(a) : pmFail(refuse(d.code).code);
}

/** Event + policy for adding or re-reading sources: writer, live event, minutes not final. `what` is "foto" or "rekaman". */
export async function forWrite(
  p: Principal,
  eventId: string,
  what: string,
): Promise<Result<Access>> {
  const a = await loadAccess(p, eventId);
  if (!a) return pmFail('NOT_FOUND');
  const d = canWriteNote(p, subject(a), a.membership);
  if (!d.ok) return pmFail(refuse(d.code).code);
  if (a.row.canceledAt) {
    return pmFail(
      'EVENT_CANCELED',
      `Acara ini sudah dibatalkan, jadi ${what} notulensi tidak bisa ditambah lagi.`,
    );
  }
  const [note] = await db
    .select({ status: eventNote.status })
    .from(eventNote)
    .where(eq(eventNote.eventId, eventId));
  if (note?.status === 'confirmed') {
    return pmFail(
      'WRONG_STATE',
      `Notulensi ini sudah ditandai final, jadi ${what} tidak bisa ditambah lagi.`,
    );
  }
  return ok(a);
}

/** The per-user AI limit; checked last, so a refused file never spends the caller's quota. */
export function gateRate(userId: string): Failure | null {
  const rate = checkMeetingAiRate(userId);
  if (!rate.limited) return null;
  const r = aiRateLimitedResponse(rate.retryAfterSeconds);
  return { ok: false, http: r.http, body: r.body, headers: r.headers };
}
