/**
 * "Ceritakan proyeknya" when the AI asks instead of drafting (plan §4.8, DOM): the question sits
 * above the story box, the typed story stays in it, "Isi form saja" carries the story into
 * Deskripsi, and a new compose clears the question.
 */
import '../support/dom-env';
import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { StoryCreateStep } from '../../app/components/projects/create/StoryCreateStep';
import { STORY_COPY } from '../../app/components/projects/create/story-create.copy';
import { FORM_COPY } from '../../app/components/projects/projects.copy';
import type { ProjectDraftResponse } from '../../server/ai/project-draft.types';
import type { IsoDate } from '../../server/metrics/types';
import { stubDocumentFonts } from '../support/dom-env';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();
beforeAll(stubDocumentFonts); // the story box is an autosize textarea

const TODAY = '2026-10-07' as IsoDate; // test-only
const CREATOR = { id: 'u-me', name: 'Dodi' }; // test-only
const STORY = 'asdf qwer zxcv'; // test-only: too unclear to draft
const QUESTION = 'Proyek apa yang ingin Anda susun?'; // test-only
const ASKS: ProjectDraftResponse = { draft: null, question: QUESTION }; // test-only
const DRAFTS: ProjectDraftResponse = {
  draft: {
    name: 'Renovasi Dapur',
    description: null,
    startDate: null,
    dueDate: null,
    priority: null,
    phases: [],
    looseTasks: [],
    memberSuggestions: [],
    unmatchedNames: [],
  },
  question: null,
}; // test-only

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

/** Answers each `POST /api/app/projects/draft` with the next queued body; anything else is empty. */
let answers: ProjectDraftResponse[] = [];
let draftCalls = 0;
let restore: () => void = () => {};
beforeEach(() => {
  answers = [];
  draftCalls = 0;
  const spy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith('/projects/draft')) {
      draftCalls += 1;
      const next = answers.shift();
      if (!next) throw new Error('no draft answer queued');
      return json(next);
    }
    return json({ items: [] });
  }) as unknown as typeof fetch);
  restore = () => spy.mockRestore();
});
afterEach(() => restore());

async function askedAbout(story = STORY) {
  answers.push(ASKS);
  const view = await renderDom(
    <StoryCreateStep
      creator={CREATOR}
      today={TODAY}
      cancelTo="/app/projects"
      onSaved={() => undefined}
      onBack={() => undefined}
    />,
  );
  const { screen } = view;
  fireEvent.change(screen.getByLabelText(STORY_COPY.textLabel), { target: { value: story } });
  fireEvent.click(screen.getByRole('button', { name: STORY_COPY.submit }));
  await settle();
  await settle();
  return view;
}

const storyBox = (screen: Awaited<ReturnType<typeof renderDom>>['screen']) =>
  screen.getByLabelText(STORY_COPY.textLabel) as HTMLTextAreaElement;

describe('the AI asks a question', () => {
  test('shows the question and the hint above the story box, which keeps the story', async () => {
    const { screen } = await askedAbout();
    expect(draftCalls).toBe(1);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain(STORY_COPY.questionTitle);
    expect(alert.textContent).toContain(QUESTION);
    expect(alert.textContent).toContain(STORY_COPY.questionHint);
    expect(storyBox(screen).value).toBe(STORY);
    expect(screen.queryByLabelText(FORM_COPY.descriptionLabel)).toBeNull();
  });

  test('"Isi form saja" opens the plain form with the story in Deskripsi', async () => {
    const { screen } = await askedAbout();
    fireEvent.click(screen.getByRole('button', { name: STORY_COPY.questionFallback }));
    await settle();
    const description = screen.getByLabelText(FORM_COPY.descriptionLabel) as HTMLTextAreaElement;
    expect(description.value).toBe(STORY);
    expect(screen.queryByLabelText(STORY_COPY.textLabel)).toBeNull();
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  test('detail added after the question is what "Isi form saja" carries', async () => {
    const { screen } = await askedAbout();
    const longer = `${STORY}. Renovasi dapur, selesai akhir bulan.`;
    fireEvent.change(storyBox(screen), { target: { value: longer } });
    await settle();
    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(storyBox(screen).value).toBe(longer);
    fireEvent.click(screen.getByRole('button', { name: STORY_COPY.questionFallback }));
    await settle();
    const description = screen.getByLabelText(FORM_COPY.descriptionLabel) as HTMLTextAreaElement;
    expect(description.value).toBe(longer);
  });

  test('composing again clears the question and shows the new draft', async () => {
    const { screen } = await askedAbout();
    answers.push(DRAFTS);
    fireEvent.change(storyBox(screen), { target: { value: 'Mau renovasi dapur bulan ini.' } });
    fireEvent.click(screen.getByRole('button', { name: STORY_COPY.submit }));
    await settle();
    await settle();
    expect(draftCalls).toBe(2);
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(screen.queryByText(STORY_COPY.questionTitle)).toBeNull();
    expect(screen.getByRole('button', { name: STORY_COPY.editStory })).toBeTruthy();
  });
});
