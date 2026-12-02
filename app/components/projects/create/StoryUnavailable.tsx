/**
 * What `?cara=cerita` shows when the server has no AI provider (QC-05): the reason and the two ways
 * that still work, instead of a story form whose "Susun draf" would end in a bare 503.
 */
import { Alert, Button, Group } from '@mantine/core';
import { FiInfo } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import { PROJECT_FORM_HREF, PROJECT_TEMPLATE_HREF } from '~/lib/project-create-mode';

export function StoryUnavailable() {
  const { chooser: CHOOSER_COPY } = useT('projectParts');
  return (
    <Alert
      color="gray"
      variant="light"
      icon={<FiInfo size="1.25em" aria-hidden />}
      title={CHOOSER_COPY.storyDisabled}
    >
      {CHOOSER_COPY.storyDisabledHint}
      <Group gap="xs" wrap="wrap" mt="sm">
        <Button component={Link} to={PROJECT_FORM_HREF}>
          {CHOOSER_COPY.toForm}
        </Button>
        <Button component={Link} to={PROJECT_TEMPLATE_HREF} variant="default">
          {CHOOSER_COPY.template.title}
        </Button>
      </Group>
    </Alert>
  );
}
