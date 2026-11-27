/** POST /app/projects/draft (QC-06): the people a story names become member suggestions, matched by code. */
import { describe, expect, it } from 'bun:test';
import type { ProjectDraftResponse } from '../../server/ai/project-draft.types';
import { installProjectDraftHarness, modelAnswer } from '../support/project-draft-harness';

const { auth, provider, f, draft, answerWith } = installProjectDraftHarness('pjdpeople');

// Names unique to this file so accounts left by other test files cannot match them. test-only
const RINA_A = 'Rinaqc Wulandari';
const RINA_B = 'Rinaqc Pratiwi';
const BUDI = 'Budiqc Santoso';

async function suggest(people: string[]) {
  answerWith(modelAnswer({ people }));
  const res = await draft();
  expect(res.status).toBe(200);
  return (res.body as ProjectDraftResponse).draft;
}

describe('member suggestions', () => {
  it('proposes the active account a name fits, as written, with no email', async () => {
    const pm = await f.user({ role: 'project_manager' });
    const budi = await f.user({ name: BUDI });
    auth.as(pm);
    const d = await suggest(['Pak Budiqc']);
    expect(d?.memberSuggestions).toEqual([
      { id: budi.id, name: BUDI, jobTitle: null, image: null, mentionedAs: 'Pak Budiqc' },
    ]);
    expect(JSON.stringify(d)).not.toContain(budi.email);
    expect(d?.unmatchedNames).toEqual([]);
  });

  it('reports a name that fits nobody, and never proposes pending or banned accounts', async () => {
    const pm = await f.user({ role: 'project_manager' });
    await f.user({ name: 'Jokoqc Pending', status: 'pending' });
    await f.user({ name: 'Jokoqc Banned', banned: true });
    auth.as(pm);
    const d = await suggest(['Jokoqc', 'Tidakada Siapapun']);
    expect(d?.memberSuggestions).toEqual([]);
    expect(d?.unmatchedNames).toEqual(['Jokoqc', 'Tidakada Siapapun']);
  });

  it('proposes every person an ambiguous name fits, each once, and leaves the caller out', async () => {
    const pm = await f.user({ role: 'project_manager', name: 'Rinaqc Pengelola' });
    const a = await f.user({ name: RINA_A });
    const b = await f.user({ name: RINA_B });
    auth.as(pm);
    const d = await suggest(['Rinaqc', 'Rinaqc Wulandari']);
    expect(d?.memberSuggestions.map((s) => s.id).sort()).toEqual([a.id, b.id].sort());
    expect(d?.memberSuggestions.every((s) => s.mentionedAs === 'Rinaqc')).toBe(true);
    expect(d?.unmatchedNames).toEqual([]);
  });

  it('drops a name that means the caller alone: they manage the project already', async () => {
    const pm = await f.user({ role: 'project_manager', name: 'Nicoqc Pengelola' });
    auth.as(pm);
    const d = await suggest(['Nicoqc']);
    expect(d?.memberSuggestions).toEqual([]);
    expect(d?.unmatchedNames).toEqual([]);
  });

  it('matches whole words only: a short honorific never fits a longer name', async () => {
    const pm = await f.user({ role: 'project_manager' });
    await f.user({ name: 'Budiqcx Raharjo' });
    auth.as(pm);
    const d = await suggest(['Budiqc']);
    expect(d?.memberSuggestions).toEqual([]);
    expect(d?.unmatchedNames).toEqual(['Budiqc']);
  });

  it('sends no account data to the model: only the story', async () => {
    const pm = await f.user({ role: 'project_manager' });
    const budi = await f.user({ name: BUDI });
    auth.as(pm);
    await suggest(['Budiqc']);
    const wire = JSON.stringify(provider.calls[0]?.body);
    for (const secret of [budi.id, budi.email, BUDI]) expect(wire).not.toContain(secret);
  });
});
