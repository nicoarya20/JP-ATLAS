/**
 * Task timeline (S2-13): user text is escaped, only http(s) becomes a link, a removed account reads
 * "Mantan anggota", and a failed send keeps the draft. C-TSK-1: no raw HTML sink in app/components/tasks.
 * The Trash moves (S6 D1) read as sentences, and an action this version does not know still renders.
 */
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { TaskTimeline } from '../../app/components/tasks/TaskTimeline';
import { commentActions, TimelineItem } from '../../app/components/tasks/TimelineItem';
import { TIMELINE_COPY } from '../../app/components/tasks/task-body.copy';
import {
  activityDetail,
  activityText,
  isSafeUrl,
  sendKeepingDraft,
  splitLinks,
} from '../../app/components/tasks/task-timeline';
import type { TimelineEntry } from '../../app/lib/tasks-api';
import { TASK_FORMER_MEMBER_LABEL } from '../../server/task/task.limits';
import { renderUi } from '../support/render-ui';

const AT = '2026-10-06T03:00:00.000Z'; // test-only
const comment = (over: Record<string, unknown> = {}) =>
  ({
    kind: 'comment',
    id: 'c-1',
    at: AT,
    author: { id: 'u-2', name: 'Sari' },
    body: 'halo',
    editedAt: null,
    ...over,
  }) as TimelineEntry;

type ActivityEntry = Extract<TimelineEntry, { kind: 'activity' }>;
const activity = (action: string, payload: unknown = { number: 7 }) =>
  ({
    kind: 'activity',
    id: `a-${action}`,
    at: AT,
    author: { id: 'u-2', name: 'Sari' },
    action,
    payload,
  }) as ActivityEntry;

const show = (entry: TimelineEntry, viewerId = 'u-1') =>
  renderUi(<TimelineItem entry={entry} taskRef="7" viewerId={viewerId} canComment />);

describe('timeline text', () => {
  it('escapes markup in a comment instead of rendering it', async () => {
    const html = await show(comment({ body: '<img src=x onerror=alert(1)>' }));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('keeps line breaks with pre-wrap', async () => {
    expect(await show(comment({ body: 'a\nb' }))).toContain('white-space:pre-wrap');
  });

  it('turns http(s) addresses into safe links and never javascript:', async () => {
    const html = await show(comment({ body: 'lihat https://contoh.id/a dan javascript:alert(1)' }));
    expect(html).toContain('href="https://contoh.id/a"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('javascript:alert(1)');
  });

  it('splitLinks drops trailing punctuation and refuses other schemes', () => {
    expect(splitLinks('cek http://a.id/x, ya').map((p) => p.value)).toEqual([
      'cek ',
      'http://a.id/x',
      ', ya',
    ]);
    expect(splitLinks('data:text/html,<b>x</b> ftp://a.id').every((p) => p.kind === 'text')).toBe(
      true,
    );
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('https://a.id')).toBe(true);
  });

  it('shows a removed account as "Mantan anggota"', async () => {
    const html = await show(comment({ author: { id: null, name: TASK_FORMER_MEMBER_LABEL } }));
    expect(html).toContain('Mantan anggota');
  });

  it('offers change and delete only on the viewer’s own comment', async () => {
    expect(await show(comment({ author: { id: 'u-1', name: 'Saya' } }))).toContain(
      'Aksi lain untuk komentar ini',
    );
    expect(await show(comment())).not.toContain('Aksi lain untuk komentar ini');
  });

  it("offers a project manager or Admin removal of someone else's comment, not changing it (T-07)", async () => {
    const html = await renderUi(
      <TimelineItem entry={comment()} taskRef="7" viewerId="u-1" canComment canModerate />,
    );
    expect(html).toContain('Aksi lain untuk komentar ini');
    expect(commentActions(false, true)).toEqual(['delete']);
    expect(commentActions(true, true)).toEqual(['edit', 'delete']);
    expect(commentActions(true, false)).toEqual(['edit', 'delete']);
    expect(commentActions(false, false)).toEqual([]);
  });

  it('writes activity as a sentence with labelled values', () => {
    const entry = {
      kind: 'activity',
      id: 'a-1',
      at: AT,
      author: { id: 'u-2', name: 'Sari' },
      action: 'priority_changed',
      payload: { from: 'medium', to: 'high' },
    } as TimelineEntry;
    expect(activityText(entry as Extract<TimelineEntry, { kind: 'activity' }>)).toBe(
      'mengubah prioritas dari Sedang ke Tinggi',
    );
  });

  it('says which meeting a task came from, and stays plain without an origin', () => {
    const origin = { eventId: 'e-1', eventTitle: 'Rapat Mingguan', confirmedByName: 'Bu Rina' }; // test-only
    expect(activityText(activity('created', { number: 7, origin }))).toBe(
      'membuat tugas ini dari rapat “Rapat Mingguan” (dikonfirmasi oleh Bu Rina)',
    );
    expect(activityText(activity('created', { number: 7 }))).toBe('membuat tugas ini');
    expect(activityText(activity('created', { number: 7, origin: { eventId: 'e-1' } }))).toBe(
      'membuat tugas ini',
    );
  });

  it('writes a phase move with both names, and a phase removal', () => {
    const base = { kind: 'activity', id: 'a-2', at: AT, author: null, action: 'phase_changed' };
    const text = (payload: object) =>
      activityText({ ...base, payload } as unknown as Extract<TimelineEntry, { kind: 'activity' }>);
    expect(text({ from: 'Desain', to: 'Bangun' })).toBe(
      'memindahkan tugas ke tahapan Bangun (dari Desain)',
    );
    expect(text({ from: null, to: 'Bangun' })).toBe('memindahkan tugas ke tahapan Bangun');
    expect(text({ from: 'Bangun', to: null })).toBe('mengeluarkan tugas dari tahapan Bangun');
  });

  it('reads a Trash move as a sentence, with the person who made it', async () => {
    expect(activityText(activity('trashed'))).toBe('menghapus tugas ini ke Sampah');
    expect(activityText(activity('restored'))).toBe('memulihkan tugas ini dari Sampah');
    const html = await show(activity('trashed'));
    expect(html).toContain('Sari');
    expect(html).toContain('menghapus tugas ini ke Sampah');
    expect(await show(activity('restored'))).toContain('memulihkan tugas ini dari Sampah');
  });

  it('still renders an action this version does not know, with no extra line', async () => {
    // History written by a newer version must read, not break the page.
    expect(activityText(activity('dibekukan', null))).toBe('mengubah tugas ini');
    expect(activityDetail(activity('dibekukan', 'bukan objek'))).toBe(null);
    expect(await show(activity('dibekukan', null))).toContain('mengubah tugas ini');
  });
});

describe('TaskTimeline heading', () => {
  it('is an h2 under the task h1, at section size (D-04)', async () => {
    const html = await renderUi(<TaskTimeline taskRef="7" viewerId="u-1" canComment={false} />);
    expect(html).toMatch(
      new RegExp(`<h2[^>]*data-order="2"[^>]*>${TIMELINE_COPY.title.replace('&', '&amp;')}</h2>`),
    );
  });
});

describe('sendKeepingDraft', () => {
  it('keeps the draft when sending fails and clears it on success', async () => {
    expect(await sendKeepingDraft('tulisan saya', async () => ({ ok: false }))).toBe(
      'tulisan saya',
    );
    expect(await sendKeepingDraft('tulisan saya', async () => ({ ok: true }))).toBe('');
  });

  it('does not send a blank draft', async () => {
    let calls = 0;
    await sendKeepingDraft('   ', async () => {
      calls += 1;
      return { ok: true };
    });
    expect(calls).toBe(0);
  });
});

describe('C-TSK-1 static scan', () => {
  it('has no dangerouslySetInnerHTML or innerHTML in app/components/tasks', () => {
    const dir = path.join(import.meta.dir, '../../app/components/tasks');
    const offenders = readdirSync(dir)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) =>
        /dangerouslySetInnerHTML|\.innerHTML/.test(readFileSync(path.join(dir, f), 'utf8')),
      );
    expect(offenders).toEqual([]);
  });
});
