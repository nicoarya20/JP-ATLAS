/** Back navigation of the event sub-pages (edit, notes): pop or replace, and the entry points. */
import { describe, expect, it } from 'bun:test';
import {
  cameFromEventPage,
  decideEventReturn,
  FROM_EVENT_DETAIL,
  FROM_EVENT_NOTES,
  isPlainLeftClick,
} from '../app/lib/event-return';

const read = (p: string) => Bun.file(new URL(`../app/${p}`, import.meta.url)).text();

describe('decideEventReturn', () => {
  it('pops when the user came from the detail and there is history', () => {
    expect(decideEventReturn(FROM_EVENT_DETAIL, { idx: 2 })).toBe('pop');
    expect(decideEventReturn({ fromEventDetail: true }, { idx: 1 })).toBe('pop');
  });
  it('pops back to notes when edit was opened from notes', () => {
    expect(decideEventReturn(FROM_EVENT_NOTES, { idx: 2 })).toBe('pop');
    expect(decideEventReturn(FROM_EVENT_NOTES, { idx: 0 })).toBe('replace');
    expect(decideEventReturn(FROM_EVENT_NOTES, null)).toBe('replace');
  });
  it('replaces without navigation state (direct visit or refresh)', () => {
    expect(decideEventReturn(null, { idx: 3 })).toBe('replace');
    expect(decideEventReturn(undefined, { idx: 3 })).toBe('replace');
    expect(decideEventReturn({ other: 1 }, { idx: 3 })).toBe('replace');
  });
  it('replaces when there is no earlier entry', () => {
    expect(decideEventReturn(FROM_EVENT_DETAIL, { idx: 0 })).toBe('replace');
    expect(decideEventReturn(FROM_EVENT_DETAIL, null)).toBe('replace');
    expect(decideEventReturn(FROM_EVENT_DETAIL, { idx: 'x' })).toBe('replace');
  });
});

describe('cameFromEventPage', () => {
  it('only accepts the exact markers', () => {
    expect(cameFromEventPage(FROM_EVENT_DETAIL)).toBe(true);
    expect(cameFromEventPage(FROM_EVENT_NOTES)).toBe(true);
    expect(cameFromEventPage({ fromEventDetail: 'true' })).toBe(false);
    expect(cameFromEventPage({ fromEventNotes: 1 })).toBe(false);
    expect(cameFromEventPage('fromEventNotes')).toBe(false);
  });
});

describe('isPlainLeftClick', () => {
  const base = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  it('lets modified and non-left clicks through to the browser', () => {
    expect(isPlainLeftClick(base)).toBe(true);
    expect(isPlainLeftClick({ ...base, button: 1 })).toBe(false);
    expect(isPlainLeftClick({ ...base, metaKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, ctrlKey: true })).toBe(false);
  });
});

describe('entry points from the detail pass the marker', () => {
  it('the menu opens edit with state', async () => {
    expect(await read('components/events/EventDetailMenu.tsx')).toMatch(
      /eventEditHref\(event\.id\), \{ state: FROM_EVENT_DETAIL \}/,
    );
  });
  it('every notes button on the detail passes state', async () => {
    const src = await read('components/events/EventNoteEntry.tsx');
    const links = src.match(/to=\{eventNotesHref/g)?.length ?? 0;
    const states = src.match(/state=\{FROM_EVENT_DETAIL\}/g)?.length ?? 0;
    expect(links).toBe(4); // Notulensi AI, Lanjut, Periksa/Lihat hasil, Buka notulensi
    expect(states).toBe(links);
  });
  it('the edit link in the notes step passes the notes marker', async () => {
    const src = await read('components/events/NoteTextStep.tsx');
    expect(src).toMatch(/to=\{eventEditHref\(event\.id\)\}\s+state=\{FROM_EVENT_NOTES\}/);
  });
  it('switching note steps replaces the entry', async () => {
    const hook = await read('components/events/useNoteTextStep.ts');
    expect(hook.match(/replace: true, state: navState/g)?.length).toBe(2);
    expect(await read('components/events/OutcomesStep.tsx')).toMatch(
      /replace\s+state=\{navState\}/,
    );
  });
});
