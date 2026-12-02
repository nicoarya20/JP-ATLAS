/** Area B (Proyek): the project screens and helpers read English for 'en' and stay word-for-word Indonesian for 'id'. */
import { describe, expect, test } from 'bun:test';
import { memberActions } from '../app/components/projects/member-actions';
import { withReleaseNote } from '../app/components/projects/member-roles';
import { ProjectCard } from '../app/components/projects/ProjectCard';
import { ProjectCreateChooser, waysOf } from '../app/components/projects/ProjectCreateChooser';
import { ProjectEmpty } from '../app/components/projects/ProjectEmpty';
import { ProjectFilters } from '../app/components/projects/ProjectFilters';
import { validateProject } from '../app/components/projects/ProjectForm';
import { ProjectList } from '../app/components/projects/ProjectList';
import { ProjectStatTiles } from '../app/components/projects/ProjectStatTiles';
import { validatePhase } from '../app/components/projects/plan/plan-form';
import { describeRange } from '../app/components/projects/plan/plan-view';
import { quickRangeLabel } from '../app/components/projects/QuickDates';
import { EMPTY_EXTEND, extendBlocker } from '../app/components/projects/summary/extend-deadline';
import { currentPhaseLine } from '../app/components/projects/summary/phase-view';
import { scheduleLine } from '../app/components/projects/summary/schedule-line';
import { NAMESPACES } from '../app/i18n/registry';
import { DEFAULT_PROJECT_FILTERS } from '../app/lib/projects-filters';
import { formatConditionReason } from '../server/metrics/condition';
import { describeActivity } from '../server/project/project-activity.dto';
import { deadlineError } from '../server/project/project-deadline.errors';
import { item, render, TODAY } from './ui/project-fixtures';

const STATS = { total: 12, active: 8, completed: 3, attention: 2 };
const noop = () => {};

describe('project list screens', () => {
  test('stat tiles: English labels and number format, Indonesian unchanged', async () => {
    const tiles = (locale: 'id' | 'en') =>
      render(
        <ProjectStatTiles stats={STATS} filters={DEFAULT_PROJECT_FILTERS} onChange={noop} />,
        locale,
      );
    const en = await tiles('en');
    for (const label of ['All projects', 'Active', 'Completed', 'Needs attention']) {
      expect(en).toContain(label);
    }
    expect(en).toContain('aria-label="Project summary"');
    const id = await tiles('id');
    for (const label of ['Semua proyek', 'Berjalan', 'Selesai', 'Perlu perhatian']) {
      expect(id).toContain(label);
    }
  });

  test('table headers and the filter bar are translated', async () => {
    const list = (locale: 'id' | 'en') =>
      render(
        <ProjectList
          items={[item()]}
          total={1}
          today={TODAY}
          empty={<p>empty</p>}
          hasMore={false}
          loadingMore={false}
          onMore={noop}
        />,
        locale,
      );
    const en = await list('en');
    for (const text of ['Project name', 'Condition', 'Progress', 'Due date', 'Lead', 'At risk']) {
      expect(en).toContain(text);
    }
    expect(en).not.toContain('Nama proyek');
    expect(await list('id')).toContain('Nama proyek');
    const bar = (locale: 'id' | 'en') =>
      render(
        <ProjectFilters filters={DEFAULT_PROJECT_FILTERS} canSeeAll={true} onChange={noop} />,
        locale,
      );
    const enBar = await bar('en');
    for (const text of ['My projects', 'All projects', 'Nearest due date']) {
      expect(enBar).toContain(text);
    }
    expect(await bar('id')).toContain('Tenggat terdekat');
  });

  test('a project card and the empty state read English', async () => {
    const en = await render(<ProjectCard project={item()} today={TODAY} />, 'en');
    expect(en).toContain('Due date');
    expect(en).not.toContain('Tenggat');
    const empty = await render(
      <ProjectEmpty kind="creator" createTo="/app/projects/new" clearTo="/app/projects" />,
      'en',
    );
    expect(empty).toContain('No projects yet.');
  });

  test('create chooser: ways and disabled reason', async () => {
    expect(waysOf(false, 'en')[1]?.disabledReason).toContain('has not been enabled');
    expect(waysOf(false)[1]?.disabledReason).toBe(
      'Ceritakan proyeknya belum diaktifkan oleh pengelola aplikasi.',
    );
    const html = await render(<ProjectCreateChooser aiEnabled={true} />, 'en');
    expect(html).toContain('Fill in the form myself');
    expect(html).toContain('Use a template');
  });
});

describe('project helpers', () => {
  test('quick-range labels and the schedule line', () => {
    expect(quickRangeLabel('w1', 'en')).toBe('1 week');
    expect(quickRangeLabel('m3', 'en')).toBe('3 months');
    expect(quickRangeLabel('w1')).toBe('1 minggu');
    const span = { startDate: '2026-10-01', dueDate: '2026-10-31' };
    expect(scheduleLine(span, TODAY, 'en')).toBe(
      'Starts 1 Oct 2026 · due 31 Oct 2026 · 24 days left',
    );
    expect(scheduleLine(span, TODAY)).toBe('Mulai 1 Okt 2026 · tenggat 31 Okt 2026 · sisa 24 hari');
    expect(scheduleLine({ ...span, dueDate: '2026-10-05' }, TODAY, 'en')).toContain(
      '2 days overdue',
    );
  });

  test('form validation messages follow the language', () => {
    const values = { name: '   ', description: '' } as Parameters<typeof validateProject>[0];
    expect(validateProject(values, 'en').name).toBe('Project name is required.');
    expect(validateProject(values).name).toBe('Nama proyek wajib diisi.');
    const phase = { name: '', description: '', startDate: null, endDate: null } as Parameters<
      typeof validatePhase
    >[0];
    expect(validatePhase(phase, 'en').name).toContain('Phase name is required');
    expect(validatePhase(phase).name).toContain('Nama tahapan wajib diisi');
  });

  test('extend-deadline blocker, phase line and plan range', () => {
    expect(extendBlocker(EMPTY_EXTEND, '2026-10-31', 'en')).toBe(
      'Choose a new due date that is later than the current one.',
    );
    expect(extendBlocker(EMPTY_EXTEND, '2026-10-31')).toBe(
      'Pilih tenggat baru yang lebih lambat dari tenggat sekarang.',
    );
    expect(currentPhaseLine([], null, 'en')).toBe('All phases are done.');
    expect(describeRange('2026-10-01', '2026-10-31', 'en')).toBe('1 Oct 2026 – 31 Oct 2026');
    expect(describeRange(null, null, 'en')).toBe('No dates set');
    expect(describeRange(null, null)).toBe('Tanggal belum diisi');
  });

  test('member rules and the release note', () => {
    const lead = { userId: 'u1', role: 'manager', isLead: true } as Parameters<
      typeof memberActions
    >[0];
    const ctx = { canManage: true, meId: 'u2', managerCount: 2 };
    expect(memberActions(lead, { ...ctx, locale: 'en' }).remove?.blocked).toContain(
      'still the lead',
    );
    expect(memberActions(lead, ctx).remove?.blocked).toContain('masih Pengelola utama');
    const release = NAMESPACES.projectMembers.en.release;
    expect(withReleaseNote(release, 'Body.', 2)).toBe(
      'Body. 2 open tasks will be unassigned from them.',
    );
    expect(withReleaseNote(release, 'Body.', 1)).toContain('1 open task will');
  });
});

describe('server-built project text', () => {
  test('condition reasons', () => {
    const past = { code: 'PAST_DUE', days: 3 } as const;
    expect(formatConditionReason(past)).toBe('tenggat lewat 3 hari');
    expect(formatConditionReason(past, NAMESPACES.projectParts.en.conditionReason)).toBe(
      '3 days past the due date',
    );
    const ratio = { code: 'OVERDUE_RATIO', late: 1, active: 5 } as const;
    expect(formatConditionReason(ratio)).toBe('1 dari 5 tugas aktif terlambat');
    expect(formatConditionReason(ratio, NAMESPACES.projectParts.en.conditionReason)).toBe(
      '1 of 5 active tasks overdue',
    );
  });

  test('the pure Indonesian default equals the dictionary', () => {
    const id = NAMESPACES.projectParts.id.conditionReason;
    const reasons = [
      { code: 'PAST_DUE', days: 2 },
      { code: 'IMPORTANT_OVERDUE', count: 2 },
      { code: 'MILESTONE_OVERDUE', count: 2 },
      { code: 'OVERDUE_RATIO', late: 1, active: 5 },
    ] as const;
    for (const r of reasons) expect(formatConditionReason(r)).toBe(formatConditionReason(r, id));
  });

  test('activity sentences keep the Indonesian wording and translate for en', () => {
    const extended = { from: '2026-10-15', to: '2026-10-31' };
    expect(describeActivity('deadline.extended', extended, 'Nico')).toBe(
      'Nico memperpanjang tenggat 15 Okt → 31 Okt',
    );
    expect(describeActivity('deadline.extended', extended, 'Nico', new Map(), 'en')).toBe(
      'Nico extended the due date 15 Oct → 31 Oct',
    );
    expect(describeActivity('status_changed', { to: 'completed' }, null, new Map(), 'en')).toBe(
      'Someone changed the project status to Completed',
    );
    expect(describeActivity('phase.reached', { name: 'Build' }, 'Ana', new Map(), 'en')).toBe(
      'Ana marked phase Build as reached',
    );
    expect(describeActivity('phase.reached', { name: 'Build' }, 'Ana')).toBe(
      'Ana menandai fase Build sudah tercapai',
    );
  });

  test('deadline refusals', () => {
    expect(deadlineError('NOT_ACTIVE')).toBe(
      'Kondisi manual hanya bisa dipasang pada proyek yang sedang berjalan.',
    );
    expect(deadlineError('NOT_ACTIVE', 'en')).toBe(
      'A manual condition can only be set on a running project.',
    );
  });
});
