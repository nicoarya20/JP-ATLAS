/** The Inbox card a live recording sends when its transcription has finished. */
import { db } from '../db';
import { logger } from '../logger';
import { emitTranscriptReady } from '../notification/emit.event';
import type { Access } from './note-sources.access';
import * as repo from './note-sources.repo';
import { safeErrFields } from './note-speakers.service';

/**
 * Tells the uploader the transcript is ready, only when the recording ended `done` (a failed or
 * taken-over job sends nothing). Never throws: a missed card must not fail the finish job. Logs ids only.
 */
export async function announceTranscriptReady(a: Access, sourceId: string): Promise<void> {
  const eventId = a.row.id;
  try {
    const source = await repo.getSource(eventId, sourceId, 'audio');
    if (source?.status !== 'done') return;
    await emitTranscriptReady(db, eventId, a.principal.id, sourceId);
  } catch (err) {
    logger.warn({ ...safeErrFields(err), eventId, sourceId }, 'transcript ready card not sent');
  }
}
