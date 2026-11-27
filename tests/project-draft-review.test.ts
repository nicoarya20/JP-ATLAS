/** Draft review screen (QC-06): phase dates/description edits, their checks, and the member suggestions. */
import { describe, expect, it } from 'bun:test';
import { phaseDateProblems } from '../app/components/projects/create/project-draft.dates';
import {
  editableDraftOf,
  editPhase,
  toCreateProjectInput,
} from '../app/components/projects/create/project-draft.flow';
import {
  mergeMembers,
  pickSuggestion,
  SUGGESTED_ROLE,
  setSuggestionRole,
  suggestionsOf,
} from '../app/components/projects/create/project-draft.members';
import { STORY_COPY } from '../app/components/projects/create/story-create.copy';
import { formatCalendarDate } from '../app/components/ui/DateText';
import type { ProjectDraft, ProjectDraftPhase } from '../server/ai/project-draft.types';

const phase = (over: Partial<ProjectDraftPhase> = {}): ProjectDraftPhase => ({
  name: 'P',
  description: null,
  startDate: null,
  endDate: null,
  tasks: [],
  ...over,
});

const base: ProjectDraft = {
  name: 'Renovasi Dapur',
  description: null,
  startDate: '2030-01-01',
  dueDate: '2030-01-31',
  priority: null,
  phases: [
    phase({ name: 'Beli', startDate: '2030-01-01', endDate: '2030-01-07', description: 'Toko A' }),
    phase({ name: 'Pasang', startDate: '2030-01-08', endDate: '2030-01-14' }),
  ],
  looseTasks: [],
  memberSuggestions: [
    { id: 'u-rina', name: 'Rina Wulandari', jobTitle: 'Desain', image: null, mentionedAs: 'Rina' },
    { id: 'u-budi', name: 'Budi Santoso', jobTitle: null, image: null, mentionedAs: 'Budi' },
  ],
  unmatchedNames: ['Joko'],
};
const RANGE = { startDate: base.startDate, dueDate: base.dueDate };

describe('editPhase', () => {
  it('changes the dates and description of one phase and sends them on create', () => {
    const d = editableDraftOf(base);
    const key = d.phases[1]?.key as string;
    const after = editPhase(editPhase(d, key, { startDate: '2030-01-10' }), key, {
      endDate: '2030-01-20',
      description: '  Tukang B  ',
    });
    expect(after.phases[0]).toEqual(d.phases[0] as (typeof d.phases)[number]); // untouched
    const body = toCreateProjectInput(after);
    expect(body.phases?.[1]).toMatchObject({
      startDate: '2030-01-10',
      endDate: '2030-01-20',
      description: 'Tukang B',
    });
    expect(body.phases?.[0]?.description).toBe('Toko A');
  });

  it('sends a cleared description as null, not an empty string', () => {
    const d = editableDraftOf(base);
    const key = d.phases[0]?.key as string;
    expect(
      toCreateProjectInput(editPhase(d, key, { description: '   ' })).phases?.[0]?.description,
    ).toBeNull();
  });
});

describe('phaseDateProblems', () => {
  const edit = (i: number, patch: Parameters<typeof editPhase>[2]) => {
    const d = editableDraftOf(base);
    return editPhase(d, d.phases[i]?.key as string, patch);
  };

  it('finds nothing in a draft whose phases are ordered and inside the project', () => {
    expect(phaseDateProblems(editableDraftOf(base).phases, RANGE).size).toBe(0);
  });

  it('refuses an end before the start', () => {
    const d = edit(0, { endDate: '2029-12-31' });
    expect(
      phaseDateProblems(d.phases, { startDate: null, dueDate: null }).get(
        d.phases[0]?.key as string,
      ),
    ).toEqual({
      endDate: STORY_COPY.phaseEndBeforeStart,
    });
  });

  it('refuses a phase that starts before the one above it', () => {
    const d = edit(1, { startDate: '2029-12-30', endDate: '2030-01-14' });
    const e = phaseDateProblems(d.phases, { startDate: null, dueDate: null });
    expect(e.get(d.phases[1]?.key as string)?.startDate).toBe(STORY_COPY.phaseOutOfOrder);
    expect(e.has(d.phases[0]?.key as string)).toBe(false);
  });

  it('keeps every phase inside the project start and due date', () => {
    const before = edit(0, { startDate: '2029-12-25' });
    expect(
      phaseDateProblems(before.phases, RANGE).get(before.phases[0]?.key as string)?.startDate,
    ).toBe(STORY_COPY.phaseBeforeProject(formatCalendarDate('2030-01-01')));
    const after = edit(1, { endDate: '2030-02-05' });
    expect(
      phaseDateProblems(after.phases, RANGE).get(after.phases[1]?.key as string)?.endDate,
    ).toBe(STORY_COPY.phaseAfterDue(formatCalendarDate('2030-01-31')));
  });

  it('checks against the dates given, so a project range edited in the form is honoured', () => {
    const d = editableDraftOf(base);
    const widerDue = { startDate: '2030-01-01', dueDate: '2030-01-10' };
    const e = phaseDateProblems(d.phases, widerDue);
    expect(e.get(d.phases[1]?.key as string)?.endDate).toBe(
      STORY_COPY.phaseAfterDue(formatCalendarDate('2030-01-10')),
    );
  });

  it('lets phases without dates pass', () => {
    const d = editableDraftOf({ ...base, phases: [phase(), phase()] });
    expect(phaseDateProblems(d.phases, RANGE).size).toBe(0);
  });
});

describe('member suggestions', () => {
  it('start unticked with the Anggota role, and the unmatched names stay as notes', () => {
    const d = editableDraftOf(base);
    expect(d.suggestions.map((s) => [s.id, s.picked, s.role])).toEqual([
      ['u-rina', false, SUGGESTED_ROLE],
      ['u-budi', false, SUGGESTED_ROLE],
    ]);
    expect(SUGGESTED_ROLE).toBe('member');
    expect(d.unmatchedNames).toEqual(['Joko']);
  });

  it('adds nobody unless a suggestion is ticked', () => {
    const list = suggestionsOf(base);
    expect(mergeMembers([], list, 'u-me')).toEqual([]);
    const ticked = setSuggestionRole(pickSuggestion(list, 'u-budi', true), 'u-budi', 'viewer');
    expect(mergeMembers([], ticked, 'u-me')).toEqual([{ userId: 'u-budi', role: 'viewer' }]);
    expect(mergeMembers([], pickSuggestion(ticked, 'u-budi', false), 'u-me')).toEqual([]);
  });

  it('keeps the form choice for someone picked twice and never re-adds the creator', () => {
    const list = pickSuggestion(
      pickSuggestion(suggestionsOf(base), 'u-rina', true),
      'u-budi',
      true,
    );
    const form = [{ userId: 'u-rina', role: 'manager' as const }];
    expect(mergeMembers(form, list, 'u-budi')).toEqual([{ userId: 'u-rina', role: 'manager' }]);
  });

  it('reads a draft from a server without the field as no suggestions', () => {
    const old = { ...base } as Partial<ProjectDraft>;
    delete old.memberSuggestions;
    delete old.unmatchedNames;
    const d = editableDraftOf(old as ProjectDraft);
    expect(d.suggestions).toEqual([]);
    expect(d.unmatchedNames).toEqual([]);
  });
});
