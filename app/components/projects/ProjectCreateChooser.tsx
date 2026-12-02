import { Badge, Button, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { useLocale, useT } from '~/i18n';
import { NAMESPACES } from '~/i18n/registry';
import { DEFAULT_LOCALE, type Locale } from '~/i18n/types';
import {
  PROJECT_FORM_HREF,
  PROJECT_STORY_HREF,
  PROJECT_TEMPLATE_HREF,
} from '~/lib/project-create-mode';

type Way = {
  id: 'form' | 'story' | 'template';
  title: string;
  body: string;
  note: string;
  href: string;
  recommended: boolean;
  /** Why the way cannot be picked right now; null when it can. */
  disabledReason: string | null;
};

/**
 * The cards in flow order. "Ceritakan proyeknya" is recommended only when the server has an AI
 * provider; without one it is off with its reason and the plain form takes the recommendation (QC-05).
 */
export function waysOf(aiEnabled: boolean, locale: Locale = DEFAULT_LOCALE): Way[] {
  const CHOOSER_COPY = NAMESPACES.projectParts[locale].chooser;
  return [
    {
      id: 'form',
      ...CHOOSER_COPY.form,
      href: PROJECT_FORM_HREF,
      recommended: !aiEnabled,
      disabledReason: null,
    },
    {
      id: 'story',
      ...CHOOSER_COPY.story,
      href: PROJECT_STORY_HREF,
      recommended: aiEnabled,
      disabledReason: aiEnabled ? null : CHOOSER_COPY.storyDisabled,
    },
    {
      id: 'template',
      ...CHOOSER_COPY.template,
      href: PROJECT_TEMPLATE_HREF,
      recommended: false,
      disabledReason: null,
    },
  ];
}

type Props = {
  /** Whether the server has an AI provider key (`aiEnabled()` from the loader). */
  aiEnabled: boolean;
};

/** The three ways to start a project (flow ②): form, "Ceritakan proyeknya" and "Pakai template". */
export function ProjectCreateChooser({ aiEnabled }: Props) {
  const locale = useLocale();
  return (
    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
      {waysOf(aiEnabled, locale).map((way) => (
        <WayCard key={way.id} way={way} />
      ))}
    </SimpleGrid>
  );
}

function WayCard({ way }: { way: Way }) {
  const { chooser: CHOOSER_COPY } = useT('projectParts');
  const titleId = `create-way-${way.id}`;
  const reasonId = `create-way-${way.id}-reason`;
  return (
    <Paper
      component="section"
      aria-labelledby={titleId}
      withBorder
      p="lg"
      h="100%"
      // The recommended way carries the heavier border the wireframe gives it.
      bd={way.recommended ? '2px solid var(--mantine-color-text)' : undefined}
    >
      <Stack justify="space-between" h="100%" gap="md">
        <Stack gap="xs">
          <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
            {/* The handoff defines three heading sizes and no h4; a card title is a section (20 px). */}
            <Title order={3} id={titleId} miw={0}>
              {way.title}
              {/* A plain span, not a Box or Text: it is here to hide a decorative glyph from
                  screen readers, not to lay anything out. */}
              {way.id === 'story' && <span aria-hidden> ✦</span>}
            </Title>
            {way.recommended && (
              <Badge variant="filled" color="dark">
                {CHOOSER_COPY.recommended}
              </Badge>
            )}
          </Group>
          <Text>{way.body}</Text>
          <Text size="sm" c="dimmed">
            {way.note}
          </Text>
          {way.disabledReason && (
            <Text size="sm" fw={600} id={reasonId}>
              {way.disabledReason}
            </Text>
          )}
        </Stack>
        {way.disabledReason ? (
          // Not a link: a way that cannot be used must not lead to a 503 screen.
          <Button fullWidth variant="default" disabled aria-describedby={reasonId}>
            {CHOOSER_COPY.unavailable}
          </Button>
        ) : (
          <Button
            component={Link}
            to={way.href}
            fullWidth
            variant={way.recommended ? 'filled' : 'default'}
          >
            {CHOOSER_COPY.choose}
          </Button>
        )}
      </Stack>
    </Paper>
  );
}
