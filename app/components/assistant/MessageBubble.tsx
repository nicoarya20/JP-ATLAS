import { Anchor, Group, Paper, Stack, Text } from '@mantine/core';
import type { AssistantLink } from '@server/assistant/assistant.dto';
import { Link } from 'react-router';
import { useT } from '~/i18n';

type Props = {
  author: 'user' | 'assistant';
  text: string;
  links?: AssistantLink[];
  stopped?: boolean;
  /** Called when a link is followed, so the drawer can close. */
  onNavigate?: () => void;
};

/** One chat bubble; content is plain text (no HTML) and links render after the answer. */
export function MessageBubble({ author, text, links = [], stopped, onNavigate }: Props) {
  const L = useT('assistant');
  const mine = author === 'user';
  return (
    <Group justify={mine ? 'flex-end' : 'flex-start'} wrap="nowrap" miw={0}>
      <Paper
        withBorder={!mine}
        p="sm"
        radius="md"
        bg={mine ? 'var(--mantine-primary-color-light)' : undefined}
        style={{ maxWidth: '90%', minWidth: 0 }}
      >
        <Stack gap="xs">
          <Text size="sm" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {text}
          </Text>
          {stopped && (
            <Text size="xs" c="dimmed">
              {L.stopped}
            </Text>
          )}
          {links.length > 0 && (
            <Stack gap={4}>
              {links.map((l) => (
                <Anchor
                  key={`${l.kind}-${l.id}`}
                  component={Link}
                  to={l.href}
                  size="sm"
                  onClick={onNavigate}
                >
                  {l.label}
                </Anchor>
              ))}
            </Stack>
          )}
        </Stack>
      </Paper>
    </Group>
  );
}
