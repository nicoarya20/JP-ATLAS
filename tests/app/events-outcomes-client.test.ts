/** Clients of the meeting outcomes and the photos of the minutes: refusals that carry data are values. */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { confirmOutcomes, eventNotesHref, noteStepOf } from '../../app/lib/events-outcomes-api';
import { retryNotePhoto, uploadNotePhoto } from '../../app/lib/events-photos-api';
import { ApiError } from '../../app/lib/http';

const SOURCE = {
  id: 's-1',
  status: 'failed',
  transcript: null,
  imageUrl: '/api/app/events/ev-1/note/photos/s-1/image',
  createdAt: '2026-10-20T03:05:00.000Z',
  deleteRawAfter: '2026-11-19T03:05:00.000Z',
  uploadedBy: { id: 'u-ana', name: 'Ana' },
};
const NOTE = { status: 'waiting_confirm', updatedAt: 'v2', revision: 5, stale: false };

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function stub(res: Response) {
  const spy = spyOn(globalThis, 'fetch').mockImplementation(
    (async () => res) as unknown as typeof fetch,
  );
  restore = () => spy.mockRestore();
  return spy;
}
const urlOf = (spy: ReturnType<typeof stub>) => {
  const [input] = spy.mock.calls[0] as [string | Request];
  return typeof input === 'string' ? input : input.url;
};

describe('confirmOutcomes', () => {
  it('POSTs the revision and returns the created tasks', async () => {
    const spy = stub(json(200, { createdTasks: [], items: [], note: NOTE, replayed: false }));
    const out = await confirmOutcomes('ev-1', 5);
    expect(out.ok).toBe(true);
    expect(urlOf(spy)).toContain('/api/app/events/ev-1/outcomes/confirm');
  });

  it('turns a 409 OUTCOMES_CHANGED into fresh data to redraw from', async () => {
    stub(
      json(409, { error: 'x', code: 'OUTCOMES_CHANGED', items: [], createdTasks: [], note: NOTE }),
    );
    const out = await confirmOutcomes('ev-1', 4);
    expect(out).toMatchObject({ ok: false, kind: 'changed', fresh: { note: NOTE } });
  });

  it('turns a 422 naming an outcome into the card to highlight', async () => {
    stub(
      json(422, {
        error: 'Tidak bisa',
        code: 'VALIDATION',
        outcomeId: 'o-2',
        reason: 'NOT_MEMBER',
      }),
    );
    const out = await confirmOutcomes('ev-1', 5);
    expect(out).toEqual({
      ok: false,
      kind: 'refused',
      message: 'Tidak bisa',
      outcomeId: 'o-2',
      reason: 'NOT_MEMBER',
    });
  });

  it('throws an ApiError for any other refusal', async () => {
    stub(json(403, { error: 'Hanya pengelola', code: 'NOT_MANAGER' }));
    await expect(confirmOutcomes('ev-1', 5)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('photo reads', () => {
  it('returns the text read from an uploaded photo', async () => {
    const spy = stub(json(201, { source: { ...SOURCE, status: 'done' }, text: 'Rilis Jumat' }));
    const file = new File([new Uint8Array([1, 2, 3])], 'a.jpg', { type: 'image/jpeg' });
    const out = await uploadNotePhoto('ev-1', file);
    expect(out).toMatchObject({ ok: true, text: 'Rilis Jumat' });
    expect(urlOf(spy)).toContain('/api/app/events/ev-1/note/photos');
  });

  it('keeps the photo of a failed read so "Coba lagi" can use it', async () => {
    stub(
      json(422, {
        error: 'Tulisan di foto tidak terbaca.',
        code: 'PHOTO_UNREADABLE',
        source: SOURCE,
      }),
    );
    const out = await retryNotePhoto('ev-1', 's-1');
    expect(out).toEqual({
      ok: false,
      code: 'PHOTO_UNREADABLE',
      message: 'Tulisan di foto tidak terbaca.',
      source: SOURCE as never,
    });
  });
});

describe('notes step links', () => {
  it('builds the step URL and reads unknown steps as the first one', () => {
    expect(eventNotesHref('ev 1', 'tugas')).toBe('/app/events/ev%201/notes?langkah=tugas');
    expect(noteStepOf('tugas')).toBe('tugas');
    expect(noteStepOf(null)).toBe('teks');
    expect(noteStepOf('suara')).toBe('teks');
  });
});
