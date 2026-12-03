/** Typed minutes on the event detail (H-D3a): who may type, the 409 without losing text, the client. */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { EventNoteEditor } from '../../app/components/events/EventNoteEditor';
import { NOTES_COPY } from '../../app/components/events/event-notes.copy';
import {
  canEditNote,
  initialNoteState,
  isDirty,
  type NoteEditorState,
  noteEditorReducer,
} from '../../app/components/events/event-notes.state';
import { saveEventNote } from '../../app/lib/events-notes-api';
import { detail, render, view } from './event-detail.fixtures';

const DRAFT = {
  body: 'Keputusan: rilis Jumat.',
  status: 'draft' as const,
  updatedAt: '2026-10-20T02:00:00.000Z',
};
const NEWER = {
  body: 'Keputusan: rilis Senin.',
  status: 'draft' as const,
  updatedAt: '2026-10-20T02:05:00.000Z',
};
const FINAL = { ...NEWER, status: 'confirmed' as const };

describe('the Notulensi section', () => {
  it('shows the box, Simpan draf and Tandai final to a guest of an event without project', async () => {
    const html = await view(
      detail({ can: { writeNote: true }, note: DRAFT, noteStatus: 'draft', project: null }),
    );
    expect(html).toContain(NOTES_COPY.title);
    expect(html).toContain(NOTES_COPY.badgeDraft);
    expect(html).toContain('<textarea');
    expect(html).toContain('Keputusan: rilis Jumat.');
    expect(html).toContain(NOTES_COPY.saveDraft);
    expect(html).toContain(NOTES_COPY.confirm);
  });

  it('hides Tandai final on a project event: its minutes close by confirming the outcomes', async () => {
    const html = await view(detail({ can: { writeNote: true }, note: DRAFT, noteStatus: 'draft' }));
    expect(html).toContain(NOTES_COPY.saveDraft);
    expect(html).not.toContain(NOTES_COPY.confirm);
    expect(html).toContain(NOTES_COPY.hintProject);
  });

  it('offers the AI minutes entry with its hint but never voice minutes (out of scope, hidden)', async () => {
    const html = await view(detail({ can: { writeNote: true } }));
    expect(html).toContain(NOTES_COPY.notesEntry);
    expect(html).toContain(NOTES_COPY.notesEntryHint);
    for (const word of ['segera hadir', 'Suara', 'Rekam']) {
      expect(html).not.toContain(word);
    }
  });

  it('reads the minutes as text, without a box, when the server does not allow writing', async () => {
    const html = await view(detail({ can: {}, note: DRAFT }));
    expect(html).toContain('Keputusan: rilis Jumat.');
    expect(html).not.toContain('<textarea');
    expect(html).not.toContain(NOTES_COPY.saveDraft);
    const none = await view(detail({ can: { writeNote: 'NOT_MEMBER' } }));
    expect(none).toContain(NOTES_COPY.empty);
    expect(none).toContain(NOTES_COPY.badgeNone);
    expect(none).not.toContain('<textarea');
  });

  it('freezes the minutes of a cancelled meeting and of a final document', async () => {
    const canceled = await view(
      detail({ can: { writeNote: true }, canceledAt: '2026-10-19T00:00:00.000Z' }),
    );
    expect(canceled).toContain(NOTES_COPY.emptyCanceled);
    expect(canceled).not.toContain('<textarea');
    const final = await view(detail({ can: { writeNote: true }, note: FINAL }));
    expect(final).toContain(NOTES_COPY.badgeConfirmed);
    expect(final).toContain('Keputusan: rilis Senin.');
    expect(final).not.toContain('<textarea');
  });

  it('canEditNote needs can.writeNote === true, an open meeting and a draft', () => {
    expect(canEditNote({ can: { writeNote: true }, canceledAt: null }, 'draft')).toBe(true);
    expect(canEditNote({ can: { writeNote: true }, canceledAt: null }, null)).toBe(true);
    expect(canEditNote({ can: { writeNote: 'IMPERSONATING' }, canceledAt: null }, null)).toBe(
      false,
    );
    expect(canEditNote({ can: { writeNote: true }, canceledAt: 'x' }, 'draft')).toBe(false);
    expect(canEditNote({ can: { writeNote: true }, canceledAt: null }, 'confirmed')).toBe(false);
  });
});

describe('the editor state', () => {
  const typed = (s: NoteEditorState, text: string) => noteEditorReducer(s, { type: 'type', text });

  it('tracks unsaved typing and moves the base onto each saved version', () => {
    let s = initialNoteState(DRAFT);
    expect(isDirty(s)).toBe(false);
    s = typed(s, 'Keputusan: rilis Jumat. Tambahan.');
    expect(isDirty(s)).toBe(true);
    s = noteEditorReducer(s, { type: 'saved', note: { ...NEWER, body: s.text } });
    expect(isDirty(s)).toBe(false);
    expect(s.base).toBe(NEWER.updatedAt);
  });

  it('a 409 keeps the typed text; "Muat versi terbaru" takes the newer one', () => {
    let s = typed(initialNoteState(DRAFT), 'Tulisanku');
    s = noteEditorReducer(s, {
      type: 'conflict',
      conflict: { code: 'NOTE_CONFLICT', message: null, latest: NEWER },
    });
    expect(s.text).toBe('Tulisanku');
    s = noteEditorReducer(s, { type: 'takeLatest' });
    expect(s).toMatchObject({ text: NEWER.body, base: NEWER.updatedAt, conflict: null });
  });

  it('"Pertahankan tulisanku" keeps the text and builds the next save on the newer version', () => {
    let s = typed(initialNoteState(DRAFT), 'Tulisanku');
    s = noteEditorReducer(s, {
      type: 'conflict',
      conflict: { code: 'NOTE_CONFLICT', message: null, latest: NEWER },
    });
    s = noteEditorReducer(s, { type: 'keepMine' });
    expect(s).toMatchObject({ text: 'Tulisanku', base: NEWER.updatedAt, conflict: null });
    expect(isDirty(s)).toBe(true);
  });

  it('a background refetch never overwrites typing, but is followed when the box is clean', () => {
    const dirty = typed(initialNoteState(DRAFT), 'Tulisanku');
    expect(noteEditorReducer(dirty, { type: 'server', note: NEWER }).text).toBe('Tulisanku');
    const clean = noteEditorReducer(initialNoteState(DRAFT), { type: 'server', note: NEWER });
    expect(clean).toMatchObject({ text: NEWER.body, base: NEWER.updatedAt });
  });

  it('renders the conflict with the newer text above the box, and only "load final" when final', async () => {
    let s = typed(initialNoteState(DRAFT), 'Tulisanku');
    s = noteEditorReducer(s, {
      type: 'conflict',
      conflict: { code: 'NOTE_CONFLICT', message: null, latest: NEWER },
    });
    const html = await render(
      <EventNoteEditor state={s} dispatch={() => {}} onSave={() => {}} saving={null} />,
    );
    expect(html).toContain(NOTES_COPY.conflictTitle);
    expect(html).toContain(NEWER.body);
    expect(html).toContain('Tulisanku');
    expect(html).toContain(NOTES_COPY.takeLatest);
    expect(html).toContain(NOTES_COPY.keepMine);
    const final = noteEditorReducer(s, {
      type: 'conflict',
      conflict: { code: 'WRONG_STATE', message: null, latest: FINAL },
    });
    const finalHtml = await render(
      <EventNoteEditor state={final} dispatch={() => {}} onSave={() => {}} saving={null} />,
    );
    expect(finalHtml).toContain(NOTES_COPY.takeFinal);
    expect(finalHtml).not.toContain(NOTES_COPY.keepMine);
  });

  it('spins only the button whose save is running', async () => {
    const s = typed(initialNoteState(DRAFT), 'Tulisanku');
    const html = await render(
      <EventNoteEditor state={s} dispatch={() => {}} onSave={() => {}} saving="draft" />,
    );
    expect(html.match(/<button[^>]*data-loading="true"/g)?.length).toBe(1);
  });
});

describe('saveEventNote', () => {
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

  it('PUTs the body, status and base to /note and returns the saved minutes', async () => {
    const spy = stub(json(200, { note: NEWER, badge: 'draft' }));
    const out = await saveEventNote('ev-1', {
      body: NEWER.body,
      status: 'draft',
      baseUpdatedAt: DRAFT.updatedAt,
    });
    expect(out).toEqual({ ok: true, note: NEWER });
    const [input, init] = spy.mock.calls[0] as [string | Request, RequestInit | undefined];
    const url = typeof input === 'string' ? input : input.url;
    expect(url).toContain('/api/app/events/ev-1/note');
    expect((init?.method ?? (input as Request).method).toUpperCase()).toBe('PUT');
    expect(String(init?.body)).toContain(DRAFT.updatedAt);
  });

  it('turns a 409 with the newer minutes into an outcome instead of a throw', async () => {
    stub(
      json(409, {
        error: 'Notulensi ini baru diubah orang lain.',
        code: 'NOTE_CONFLICT',
        note: NEWER,
      }),
    );
    const out = await saveEventNote('ev-1', { body: 'x', status: 'draft', baseUpdatedAt: null });
    expect(out).toEqual({
      ok: false,
      code: 'NOTE_CONFLICT',
      message: 'Notulensi ini baru diubah orang lain.',
      latest: NEWER,
    });
  });

  it('throws an ApiError for a cancelled meeting (409 without minutes)', async () => {
    stub(json(409, { error: 'Acara ini sudah dibatalkan.', code: 'EVENT_CANCELED' }));
    await expect(
      saveEventNote('ev-1', { body: 'x', status: 'draft', baseUpdatedAt: null }),
    ).rejects.toMatchObject({ status: 409, code: 'EVENT_CANCELED' });
  });
});
