/**
 * "Ceritakan proyeknya" end to end (plan §4): the story form, then the draft review, with every AI
 * fallback (disabled, down, rate limited, ambiguous) still ending in a usable plain form.
 */
import { Stack } from '@mantine/core';
import type { ProjectDraft } from '@server/ai/project-draft.types';
import type { IsoDate } from '@server/metrics/types';
import { useEffect, useState } from 'react';
import { fieldErrors, ProjectForm } from '~/components/projects/ProjectForm';
import { useProjectActions } from '~/components/projects/useProjectActions';
import { notify } from '~/components/ui/notify';
import { useT } from '~/i18n';
import type { ProjectCreateInput } from '~/lib/projects-api';
import { StoryDraftReview } from './StoryDraftReview';
import { StoryForm } from './StoryForm';
import { StoryQuestion } from './StoryQuestion';
import { useProjectDraft } from './useProjectDraft';

const TICK_MS = 1000;

type Person = { id: string; name: string };
type Props = {
  creator: Person;
  today: IsoDate;
  cancelTo: string;
  onSaved: (projectId: string) => void;
  onBack: () => void;
};

export function StoryCreateStep({ creator, today, cancelTo, onSaved, onBack }: Props) {
  const { story: COPY } = useT('projectCreate');
  const draftHook = useProjectDraft();
  const { create } = useProjectActions();
  const [draft, setDraft] = useState<ProjectDraft | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  // The story as typed (kept live), so "Ubah cerita" on the review screen and "Isi form saja"
  // on the question both carry the user's text instead of losing it.
  const [story, setStory] = useState('');
  const [rateLimitedFor, setRateLimitedFor] = useState(0);

  useEffect(() => {
    if (rateLimitedFor <= 0) return;
    const id = setInterval(() => setRateLimitedFor((s) => Math.max(0, s - 1)), TICK_MS);
    return () => clearInterval(id);
  }, [rateLimitedFor]);

  const create_ = async (input: ProjectCreateInput) => {
    const res = await create.run(input);
    if (res.ok) {
      onSaved(res.data.id);
      return null;
    }
    return fieldErrors(res.error) ?? {};
  };

  const compose = async (text: string) => {
    setStory(text);
    setQuestion(null); // a new compose answers (or replaces) the previous question
    const outcome = await draftHook.compose(text);
    if (outcome.kind === 'ok') {
      setDraft(outcome.body.draft);
      setQuestion(outcome.body.question);
      return;
    }
    if (outcome.kind === 'fallback') {
      setFallbackText(text);
      notify.error(COPY.genericError, COPY.fallbackNotice);
      return;
    }
    if (outcome.kind === 'rate') {
      setRateLimitedFor(outcome.seconds);
      notify.error(COPY.genericError, COPY.rateLimited(outcome.seconds));
      return;
    }
    notify.error(COPY.genericError, outcome.message);
  };

  if (draft) {
    return (
      <StoryDraftReview
        draft={draft}
        today={today}
        creator={creator}
        creating={create.loading}
        onCreate={create_}
        onBack={() => {
          setDraft(null);
          setQuestion(null);
        }}
        cancelTo={cancelTo}
      />
    );
  }

  // Fallback (AI down, or "Isi form saja" on the question): a plain form, never a dead end.
  // No extra "back" button here: the page header already links back to the chooser, and the form
  // has its own "Batal".
  if (fallbackText !== null) {
    return (
      <ProjectForm
        creator={creator}
        today={today}
        submitting={create.loading}
        cancelTo={cancelTo}
        initialValues={{ description: fallbackText }}
        onSubmit={create_}
      />
    );
  }

  // An open question (story too unclear) sits above the story box; the box keeps its place in the
  // tree, so the typed text survives the alert appearing and going.
  return (
    <Stack gap="md">
      {question !== null && (
        <StoryQuestion question={question} onFallback={() => setFallbackText(story.trim())} />
      )}
      <StoryForm
        initialText={story}
        loading={draftHook.loading}
        rateLimitedFor={rateLimitedFor}
        onSubmit={compose}
        onBack={onBack}
        onTextChange={setStory}
      />
    </Stack>
  );
}
