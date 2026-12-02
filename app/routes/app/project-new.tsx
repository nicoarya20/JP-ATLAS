import { Alert } from '@mantine/core';
import { canCreateProject } from '@server/access/project.policy';
import { aiAvailable } from '@server/ai/ai.resolve';
import { requireUser } from '@server/guard';
import { METRICS } from '@server/metrics/config';
import { isoDateIn } from '@server/metrics/dates';
import { toPrincipal } from '@server/project/membership.query';
import { useEffect, useState } from 'react';
import { FiLock } from 'react-icons/fi';
import { data, useNavigate, useSearchParams } from 'react-router';
import { StoryCreateStep } from '~/components/projects/create/StoryCreateStep';
import { StoryUnavailable } from '~/components/projects/create/StoryUnavailable';
import { TemplateCreateStep } from '~/components/projects/create/TemplateCreateStep';
import { useProjectListHref } from '~/components/projects/list-return';
import { projectHref } from '~/components/projects/ProjectCard';
import { ProjectCreateChooser } from '~/components/projects/ProjectCreateChooser';
import { fieldErrors, ProjectForm } from '~/components/projects/ProjectForm';
import { useProjectActions } from '~/components/projects/useProjectActions';
import { PageContainer } from '~/components/ui/PageContainer';
import { PageHeader } from '~/components/ui/PageHeader';
import { metaMessages, useT } from '~/i18n';
import { createModeOf, PROJECT_CHOOSER_PATH } from '~/lib/project-create-mode';
import type { Route } from './+types/project-new';

export function meta({ matches }: Route.MetaArgs) {
  const t = metaMessages('projects', matches).meta;
  return [{ title: `${t.create} — Simple PM` }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const actor = await requireUser(request);
  // The server's policy decides; a Member opening the URL gets a 403 page with the reason.
  if (!canCreateProject(toPrincipal(actor)).ok)
    return data({ allowed: false as const }, { status: 403 });
  return {
    allowed: true as const,
    // "Ceritakan proyeknya" needs a provider key; without one the chooser turns it off (QC-05).
    aiEnabled: await aiAvailable('project_draft'),
    creator: { id: actor.user.id, name: actor.user.name },
    today: isoDateIn(new Date(), METRICS.TIME_ZONE),
  };
}

export default function ProjectNewPage({ loaderData }: Route.ComponentProps) {
  const { chooser: CHOOSER_COPY } = useT('projectParts');
  const { form: FORM_COPY } = useT('projects');
  const { create } = useProjectActions();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [savedId, setSavedId] = useState<string | null>(null);
  // Navigate after the guard re-rendered without the unsaved-changes block.
  useEffect(() => {
    if (savedId) navigate(projectHref(savedId));
  }, [savedId, navigate]);
  // Back to the list as it was left, filters and view included (PD-04).
  const listHref = useProjectListHref();
  const back = { to: listHref, label: FORM_COPY.back };

  if (!loaderData.allowed) {
    return (
      <PageContainer>
        <PageHeader title={FORM_COPY.title} back={back} />
        <Alert color="gray" variant="light" icon={<FiLock size="1.25em" aria-hidden />}>
          {FORM_COPY.forbidden}
        </Alert>
      </PageContainer>
    );
  }
  const mode = createModeOf(search);
  const chooserBack = { to: PROJECT_CHOOSER_PATH, label: CHOOSER_COPY.backToChooser };

  // Step ②: the bare URL asks how to start; only a `?cara=...` value shows a step ③ screen.
  if (mode === 'choose') {
    return (
      <PageContainer>
        <PageHeader title={CHOOSER_COPY.title} description={CHOOSER_COPY.description} back={back} />
        <ProjectCreateChooser aiEnabled={loaderData.aiEnabled} />
      </PageContainer>
    );
  }
  if (mode === 'cerita') {
    return (
      <PageContainer>
        <PageHeader
          title={CHOOSER_COPY.story.title}
          description={CHOOSER_COPY.story.body}
          back={chooserBack}
        />
        {loaderData.aiEnabled ? (
          <StoryCreateStep
            creator={loaderData.creator}
            today={loaderData.today}
            cancelTo={listHref}
            onSaved={setSavedId}
            onBack={() => navigate(PROJECT_CHOOSER_PATH)}
          />
        ) : (
          <StoryUnavailable />
        )}
      </PageContainer>
    );
  }
  if (mode === 'template') {
    return (
      <PageContainer>
        <PageHeader
          title={CHOOSER_COPY.template.title}
          description={CHOOSER_COPY.template.body}
          back={chooserBack}
        />
        <TemplateCreateStep
          creator={loaderData.creator}
          today={loaderData.today}
          onSaved={setSavedId}
        />
      </PageContainer>
    );
  }
  return (
    <PageContainer>
      <PageHeader title={FORM_COPY.title} description={FORM_COPY.description} back={chooserBack} />
      <ProjectForm
        creator={loaderData.creator}
        today={loaderData.today}
        submitting={create.loading}
        cancelTo={listHref}
        onSubmit={async (input) => {
          const res = await create.run(input);
          if (res.ok) {
            setSavedId(res.data.id);
            return null;
          }
          return fieldErrors(res.error) ?? {};
        }}
      />
    </PageContainer>
  );
}
