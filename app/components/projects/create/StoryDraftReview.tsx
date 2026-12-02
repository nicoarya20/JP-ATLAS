/**
 * Review screen of "Ceritakan proyeknya" (plan §4.8): the `ProjectForm` pre-filled from the draft,
 * the editable phase/task list (dates and description included, QC-06) and the people the story
 * names, proposed unticked. Templates are saved from a created project, not from this draft.
 *
 * The phase dates are checked against the project range twice: live against the draft's dates, and
 * again on submit against the dates actually in the form (the user may have changed them there).
 */
import { Alert, Button, Group, Stack } from '@mantine/core';
import type { ProjectDraft } from '@server/ai/project-draft.types';
import type { IsoDate } from '@server/metrics/types';
import { useState } from 'react';
import { FiHelpCircle } from 'react-icons/fi';
import { type fieldErrors, ProjectForm } from '~/components/projects/ProjectForm';
import { notify } from '~/components/ui/notify';
import { useLocale, useT } from '~/i18n';
import type { ProjectCreateInput } from '~/lib/projects-api';
import { DraftMemberSuggestions } from './DraftMemberSuggestions';
import { DraftReviewList } from './DraftReviewList';
import { type ProjectRange, phaseDateProblems } from './project-draft.dates';
import {
  editableDraftOf,
  editPhase,
  removePhase,
  removeTask,
  renamePhase,
  renameTask,
  toCreateProjectInput,
} from './project-draft.flow';
import { mergeMembers, pickSuggestion, setSuggestionRole } from './project-draft.members';

type Person = { id: string; name: string };
type Props = {
  draft: ProjectDraft;
  today: IsoDate;
  creator: Person;
  creating: boolean;
  onCreate: (input: ProjectCreateInput) => Promise<ReturnType<typeof fieldErrors>>;
  onBack: () => void;
  cancelTo: string;
};

export function StoryDraftReview({
  draft,
  today,
  creator,
  creating,
  onCreate,
  onBack,
  cancelTo,
}: Props) {
  const locale = useLocale();
  const { story: COPY } = useT('projectCreate');
  const [edited, setEdited] = useState(() => editableDraftOf(draft));
  const [range, setRange] = useState<ProjectRange>(() => ({
    startDate: draft.startDate,
    dueDate: draft.dueDate,
  }));
  const dateErrors = phaseDateProblems(edited.phases, range, locale);

  const merge = (input: ProjectCreateInput): ProjectCreateInput => {
    const body = toCreateProjectInput(edited);
    const members = mergeMembers(input.members ?? [], edited.suggestions, creator.id);
    return { ...input, members, phases: body.phases, looseTasks: body.looseTasks };
  };

  const submit = async (input: ProjectCreateInput) => {
    const submitted = { startDate: input.startDate ?? null, dueDate: input.dueDate ?? null };
    setRange(submitted);
    if (phaseDateProblems(edited.phases, submitted, locale).size > 0) {
      notify.error(COPY.submitFailed, COPY.phaseDatesInvalid);
      return {}; // keeps the form open; the problems show under each phase's dates
    }
    return onCreate(merge(input));
  };

  return (
    <Stack gap="lg">
      <Alert color="atlas" variant="light" icon={<FiHelpCircle size="1.25em" aria-hidden />}>
        {COPY.reviewDescription}
      </Alert>
      <DraftReviewList
        draft={edited}
        dateErrors={dateErrors}
        onRenamePhase={(key, name) => setEdited((d) => renamePhase(d, key, name))}
        onEditPhase={(key, patch) => setEdited((d) => editPhase(d, key, patch))}
        onRenameTask={(key, title) => setEdited((d) => renameTask(d, key, title))}
        onRemovePhase={(key) => setEdited((d) => removePhase(d, key))}
        onRemoveTask={(key) => setEdited((d) => removeTask(d, key))}
      />
      <DraftMemberSuggestions
        suggestions={edited.suggestions}
        unmatchedNames={edited.unmatchedNames}
        onPick={(id, picked) =>
          setEdited((d) => ({ ...d, suggestions: pickSuggestion(d.suggestions, id, picked) }))
        }
        onRole={(id, role) =>
          setEdited((d) => ({ ...d, suggestions: setSuggestionRole(d.suggestions, id, role) }))
        }
      />
      <ProjectForm
        creator={creator}
        today={today}
        submitting={creating}
        cancelTo={cancelTo}
        initialValues={{
          name: edited.name,
          description: edited.description,
          startDate: edited.startDate,
          dueDate: edited.dueDate,
          priority: edited.priority ?? 'medium',
        }}
        onSubmit={submit}
      />
      <Group justify="flex-start">
        {/* Back to the story form with the text kept; the chooser link is the page header's. */}
        <Button variant="subtle" onClick={onBack} disabled={creating}>
          {COPY.editStory}
        </Button>
      </Group>
    </Stack>
  );
}
