/** TD-01 wording: the T2 dialogs state how many open tasks a change releases, and the task history says why. */
import { describe, expect, it } from 'bun:test';
import { withReleaseNote } from '../../app/components/projects/member-roles';
import { CONFIRM_COPY } from '../../app/components/projects/projects.copy';
import { activityDetail } from '../../app/components/tasks/task-timeline';
import { projectMembersId } from '../../app/i18n/projectMembers.id';
import type { TimelineEntry } from '../../app/lib/tasks-api';
import { releasesTasks } from '../../server/project/member-release.rules';

type ActivityEntry = Extract<TimelineEntry, { kind: 'activity' }>;
const released = (payload: unknown) =>
  ({
    kind: 'activity',
    id: 'a-1',
    at: '2026-11-27T03:00:00.000Z', // test-only
    author: { id: 'u-2', name: 'Sari' },
    action: 'assignee_changed',
    payload,
  }) as ActivityEntry;

describe('releasesTasks', () => {
  it('releases on removal and on a move to viewer, never otherwise', () => {
    expect(releasesTasks('member', null)).toBe(true);
    expect(releasesTasks('manager', null)).toBe(true);
    expect(releasesTasks('member', 'viewer')).toBe(true);
    expect(releasesTasks('manager', 'viewer')).toBe(true);
    expect(releasesTasks('member', 'manager')).toBe(false);
    expect(releasesTasks('manager', 'member')).toBe(false);
    expect(releasesTasks('viewer', null)).toBe(false);
    expect(releasesTasks('viewer', 'member')).toBe(false);
  });
});

const RELEASE = projectMembersId.release;

describe('T2 dialog bodies', () => {
  it('states the number of open tasks the removal releases', () => {
    expect(withReleaseNote(RELEASE, CONFIRM_COPY.removeBody, 3)).toBe(
      'Ia tidak bisa lagi melihat proyek ini. 3 tugas terbuka akan dilepas dari pengerjanya.',
    );
  });

  it('says nothing extra for zero tasks or a change that releases none', () => {
    expect(withReleaseNote(RELEASE, CONFIRM_COPY.removeBody, 0)).toBe(CONFIRM_COPY.removeBody);
    const body = CONFIRM_COPY.roleBody('Anggota');
    expect(withReleaseNote(RELEASE, body, undefined)).toBe(body);
  });

  it('still warns without a number when the count could not be loaded', () => {
    expect(withReleaseNote(RELEASE, '', null)).toBe(
      'Tugas terbukanya di proyek ini akan dilepas dari pengerjanya.',
    );
    expect(withReleaseNote(RELEASE, CONFIRM_COPY.roleBody('Pemantau'), null)).toContain(
      'akan dilepas dari pengerjanya',
    );
  });
});

describe('task history of a release', () => {
  it('names the reason under the assignee row', () => {
    expect(activityDetail(released({ from: 'u-1', to: null, reason: 'member_removed' }))).toBe(
      'Pengerjanya dikeluarkan dari proyek.',
    );
    expect(activityDetail(released({ from: 'u-1', to: null, reason: 'member_demoted' }))).toBe(
      'Pengerjanya kini Pemantau di proyek ini.',
    );
  });

  it('adds no line to an ordinary reassignment or an unknown reason', () => {
    expect(activityDetail(released({ from: 'u-1', to: 'u-3' }))).toBeNull();
    expect(activityDetail(released({ from: 'u-1', to: null, reason: 'lainnya' }))).toBeNull();
  });
});
