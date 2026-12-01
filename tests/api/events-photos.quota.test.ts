/** Meeting photo upload when the AI daily quota is spent: source fails, 403 carries code + resetAt. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { eq } from 'drizzle-orm';
import { Elysia } from 'elysia';
import { AiQuotaError } from '../../server/ai/ai.quota';
import * as photoAi from '../../server/ai/meeting-photo.service';
import { meetingAiLimiter } from '../../server/ai/meeting-photo.service';
import { eventPhotosApi } from '../../server/api/app-events.photos';
import { db } from '../../server/db';
import { eventNoteSource } from '../../server/db/schema';
import { createEventFactory } from '../event/factory.event';
import { aiState, installFakeStorage, PNG } from '../event/support.note-sources';
import { type Json, resetApiLimiters } from '../support/api';
import { installAuthSpies } from '../support/auth';
import { createCleaner } from '../support/cleanup';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const auth = installAuthSpies();
const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evpq' });
const events = createEventFactory({ tag: 'evpq-t', now: () => new Date() });
const fake = installFakeStorage();
const router = new Elysia({ prefix: '/api/app/events' }).use(eventPhotosApi);
const read = spyOn(photoAi, 'transcribePhoto');
const RESET_AT = new Date('2026-12-02T17:00:00.000Z');

let host: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    host = await f.user();
    project = await f.project({ lead: host, members: [] });
  });
});
beforeEach(() => {
  auth.as(null);
  resetApiLimiters();
  meetingAiLimiter.reset();
  fake.enabled = true;
  fake.objects.clear();
  aiState.enabled = true;
  read.mockReset();
  read.mockImplementation(async () => {
    throw new AiQuotaError(RESET_AT);
  });
});
afterEach(() => events.flush());
afterAll(async () => {
  read.mockRestore();
  fake.restore();
  await events.flush();
  await cleaner.flushAll();
});

describe('AI quota exhausted on photo upload', () => {
  it('answers 403 AI_QUOTA_EXCEEDED with resetAt and marks the source failed', async () => {
    const e = await events.event({ creator: host, project });
    auth.as(host);
    const form = new FormData();
    form.append('file', new Blob([PNG as BlobPart]), 'foto.png');
    const res = await router.handle(
      new Request(`http://localhost/api/app/events/${e.id}/note/photos`, {
        method: 'POST',
        body: form,
      }),
    );
    const body = (await res.json()) as Json;
    expect(res.status).toBe(403);
    expect(body.code).toBe('AI_QUOTA_EXCEEDED');
    expect(body.resetAt).toBe(RESET_AT.toISOString());
    expect((body.source as Json).status).toBe('failed');

    const rows = await db.select().from(eventNoteSource).where(eq(eventNoteSource.eventId, e.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe('failed');
  });
});
