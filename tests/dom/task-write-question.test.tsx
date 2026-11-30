/**
 * "Tulis saja ✦" when the AI asks an open question (DOM): the question and its hint show with the
 * story under "Tulisanmu", and "Tambah keterangan" returns to the editable box with the text intact.
 */
import '../support/dom-env';
import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { TaskCreateModes } from '../../app/components/tasks/TaskCreateModes';
import { WRITE_COPY } from '../../app/components/tasks/task-draft.copy';
import { newTaskValues } from '../../app/components/tasks/task-form';
import type { TaskDraftResponse } from '../../server/ai/task-draft.types';
import type { IsoDate } from '../../server/metrics/types';
import type { TaskFormProject } from '../../server/task/task-form.query';
import { stubDocumentFonts } from '../support/dom-env';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();
beforeAll(stubDocumentFonts); // the story box is an autosize textarea

const TODAY = '2026-10-07' as IsoDate; // test-only
const VIEWER = { id: 'u-me', name: 'Dodi' }; // test-only
const KINDS = [{ id: 'k-task', name: 'Tugas', baseKind: 'task' as const }]; // test-only
const PROJECTS: TaskFormProject[] = [{ id: 'p-1', name: 'Atlas', kinds: KINDS, phases: [] }]; // test-only
const STORY = 'beresin yang kemarin itu'; // test-only: too vague to draft
const QUESTION = 'Apa yang perlu dibereskan?'; // test-only
const ASKS: TaskDraftResponse = { drafts: [], question: { text: QUESTION, draftIndexes: [] } }; // test-only

let draftCalls = 0;
let restore: () => void = () => {};
beforeEach(() => {
  draftCalls = 0;
  const spy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith('/tasks/draft')) draftCalls += 1;
    const body = url.pathname.endsWith('/tasks/draft') ? ASKS : { items: [] };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch);
  restore = () => spy.mockRestore();
});
afterEach(() => restore());

async function asked() {
  const view = await renderDom(
    <TaskCreateModes
      aiEnabled
      projects={PROJECTS}
      initialValues={newTaskValues('p-1', null)}
      viewer={VIEWER}
      today={TODAY}
      cancelTo="/app/tasks"
      onSubmitted={() => undefined}
    />,
  );
  const { screen } = view;
  fireEvent.change(screen.getByLabelText(WRITE_COPY.boxLabel), { target: { value: STORY } });
  fireEvent.click(screen.getByRole('button', { name: WRITE_COPY.compose }));
  await settle();
  await settle();
  return view;
}

describe('an open question', () => {
  test('shows the question and its hint, with the story under "Tulisanmu"', async () => {
    const { screen } = await asked();
    expect(draftCalls).toBe(1);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain(WRITE_COPY.questionTitle);
    expect(alert.textContent).toContain(QUESTION);
    expect(alert.textContent).toContain(WRITE_COPY.questionOpenHint);
    const yourText = screen.getByText(WRITE_COPY.yourText);
    expect(yourText.parentElement?.textContent).toContain(STORY);
    expect(screen.queryByLabelText(WRITE_COPY.boxLabel)).toBeNull();
  });

  test('"Tambah keterangan" returns to the editable box with the story intact', async () => {
    const { screen } = await asked();
    fireEvent.click(screen.getByRole('button', { name: WRITE_COPY.editBackAnswer }));
    await settle();
    const box = screen.getByLabelText(WRITE_COPY.boxLabel) as HTMLTextAreaElement;
    expect(box.value).toBe(STORY);
    expect(box.disabled).toBe(false);
    expect(screen.queryByText(QUESTION)).toBeNull();
  });
});
