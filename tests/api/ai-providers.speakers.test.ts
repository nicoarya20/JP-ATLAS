/** POST /api/ai-providers/meeting_speakers/sample: guard, file checks, unconfigured slot and the AssemblyAI round trip. */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from 'bun:test';
import { and, eq } from 'drizzle-orm';
import Elysia from 'elysia';
import { resetTestRate } from '../../server/ai/ai.provider-test';
import { invalidateAiSlots } from '../../server/ai/ai.resolve';
import { upsertSlot } from '../../server/ai/ai.slots.repo';
import { aiProvidersSpeakersApi } from '../../server/api/ai-providers.speakers';
import { auth } from '../../server/auth';
import { db } from '../../server/db';
import { aiProviderSlot, auditLog, user } from '../../server/db/schema';
import { aiUsageEvent } from '../../server/db/schema.ai-usage';
import { NOTE_AUDIO_MAX_BYTES } from '../../server/event/note-recordings.storage';
import * as rolesMod from '../../server/roles';
import { testUser } from '../support/accounts';
import { purgeLedgerForFeatureSlots } from '../support/ai.ledger-cleanup';

const actorId = `aisp-${crypto.randomUUID().slice(0, 8)}`;
const ctx = { role: 'super-admin' };
const spies = [
  spyOn(auth.api, 'getSession').mockImplementation((async () => ({
    user: { approvalStatus: 'approved', id: actorId, email: `${actorId}@test.local` },
  })) as unknown as typeof auth.api.getSession),
  spyOn(rolesMod, 'resolveUserRole').mockImplementation(async () => ctx.role as 'member'),
];
const app = new Elysia({ prefix: '/api' }).use(aiProvidersSpeakersApi);
const KEY = 'aai-test-key-1234'; // test-only
const prevMaster = process.env.SIMPLE_PM_AI_MASTER_KEY;
const realFetch = globalThis.fetch;
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]); // "ID3" header, test-only
let providerUrls: string[] = [];
let providerAuth: string[] = [];
let providerStatus = 200;

async function sample(file?: Blob) {
  const form = new FormData();
  if (file) form.append('file', file, 'podcast.mp3');
  const res = await app.handle(
    new Request('http://localhost/api/ai-providers/meeting_speakers/sample', {
      method: 'POST',
      body: form,
    }),
  );
  // biome-ignore lint/suspicious/noExplicitAny: response fields are asserted one by one
  return { status: res.status, body: (await res.json()) as any };
}

const saveSlot = () =>
  upsertSlot(
    {
      feature: 'meeting_speakers',
      adapter: 'assemblyai_transcription',
      preset: 'assemblyai',
      baseUrl: 'https://aai.example.test', // test-only
      model: 'assemblyai-stt-3-7',
      apiKey: KEY,
    },
    actorId,
  );

async function cleanup() {
  await purgeLedgerForFeatureSlots(['meeting_speakers']);
  await db.delete(aiProviderSlot).where(eq(aiProviderSlot.feature, 'meeting_speakers'));
  invalidateAiSlots();
}

beforeAll(async () => {
  await db.insert(user).values(
    testUser({
      id: actorId,
      name: actorId,
      email: `${actorId}@test.local`,
      emailVerified: false,
      role: 'admin',
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );
});

beforeEach(async () => {
  process.env.SIMPLE_PM_AI_MASTER_KEY = Buffer.from(
    crypto.getRandomValues(new Uint8Array(32)),
  ).toString('base64');
  ctx.role = 'super-admin';
  await cleanup();
  resetTestRate();
  providerUrls = [];
  providerAuth = [];
  providerStatus = 200;
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    providerUrls.push(url);
    providerAuth.push(String((init?.headers as Record<string, string>)?.authorization));
    if (providerStatus !== 200) return new Response('{}', { status: providerStatus });
    if (url.endsWith('/v2/upload')) return Response.json({ upload_url: 'https://cdn.test/u' });
    if (init?.method === 'POST') return Response.json({ id: 'tr_9', status: 'queued' });
    return Response.json({
      status: 'completed',
      audio_duration: 95,
      utterances: [
        { speaker: 'A', start: 0, end: 4000, text: 'Selamat datang di podcast.' },
        { speaker: 'B', start: 4100, end: 9000, text: 'Terima kasih.' },
      ],
    });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

afterAll(async () => {
  await cleanup();
  await db.delete(auditLog).where(eq(auditLog.actorId, actorId));
  await db.delete(user).where(eq(user.id, actorId));
  for (const s of spies) s.mockRestore();
  if (prevMaster === undefined) delete process.env.SIMPLE_PM_AI_MASTER_KEY;
  else process.env.SIMPLE_PM_AI_MASTER_KEY = prevMaster;
});

describe('access', () => {
  for (const role of ['member', 'project_manager', 'admin']) {
    test(`${role} gets 403 and nothing is sent`, async () => {
      ctx.role = role;
      await saveSlot();
      const res = await sample(new Blob([MP3]));
      expect(res.status).toBe(403);
      expect(providerUrls).toEqual([]);
    });
  }
});

describe('file checks', () => {
  test('no file is 400 FILE_REQUIRED', async () => {
    const res = await sample();
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('FILE_REQUIRED');
  });

  test('a non-audio file is 415 UNSUPPORTED_MEDIA, whatever its declared type', async () => {
    const res = await sample(new Blob(['<html>not audio</html>'], { type: 'audio/mpeg' }));
    expect(res.status).toBe(415);
    expect(res.body.code).toBe('UNSUPPORTED_MEDIA');
  });

  test('a file over the recording limit is 413 FILE_TOO_LARGE', async () => {
    const big = new Uint8Array(NOTE_AUDIO_MAX_BYTES + 1);
    big.set(MP3);
    const res = await sample(new Blob([big]));
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('FILE_TOO_LARGE');
    expect(providerUrls).toEqual([]);
  });
});

describe('slot state', () => {
  test('an empty slot is 409 AI_DISABLED and nothing is sent', async () => {
    const res = await sample(new Blob([MP3]));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('AI_DISABLED');
    expect(providerUrls).toEqual([]);
  });
});

describe('round trip', () => {
  test('answers the speaker-labelled transcript and records audio seconds, not text', async () => {
    await saveSlot();
    const res = await sample(new Blob([MP3]));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      speakerCount: 2,
      durationSeconds: 95,
      utterances: [
        { speaker: 1, startMs: 0, endMs: 4000, text: 'Selamat datang di podcast.' },
        { speaker: 2, startMs: 4100, endMs: 9000, text: 'Terima kasih.' },
      ],
    });
    expect(providerUrls[0]).toBe('https://aai.example.test/v2/upload');
    expect(new Set(providerAuth)).toEqual(new Set([KEY]));

    await Bun.sleep(50); // the ledger write is fire-and-forget
    const rows = await db
      .select()
      .from(aiUsageEvent)
      .where(and(eq(aiUsageEvent.feature, 'meeting_speakers'), eq(aiUsageEvent.userId, actorId)));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: 'test', status: 'ok', audioSeconds: 95 });
    expect(JSON.stringify(rows[0])).not.toContain('podcast');
  });

  test('a rejected key comes back as ok:false auth without the key', async () => {
    await saveSlot();
    providerStatus = 401;
    const res = await sample(new Blob([MP3]));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: false, failure: 'auth', httpStatus: 401 });
    expect(JSON.stringify(res.body)).not.toContain(KEY);
  });
});
