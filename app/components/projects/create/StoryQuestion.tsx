/** The AI's question when the story is too unclear to draft (plan §4.8): add detail, or "Isi form saja". */
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { FiHelpCircle } from 'react-icons/fi';
import { WRAP_ANYWHERE } from '~/components/pm/text-wrap';
import { useT } from '~/i18n';

type Props = {
  question: string;
  /** Leaves the story box for the plain form, with the story moved to Deskripsi. */
  onFallback: () => void;
};

/** Alert above the story box with the question, a hint to add detail, and the plain-form way out. */
export function StoryQuestion({ question, onFallback }: Props) {
  const { story: COPY } = useT('projectCreate');
  return (
    <Alert
      color="atlas"
      variant="light"
      title={COPY.questionTitle}
      icon={<FiHelpCircle size="1.25em" aria-hidden />}
    >
      <Stack gap="sm">
        <Text fw={600} style={WRAP_ANYWHERE}>
          {question}
        </Text>
        <Text size="sm">{COPY.questionHint}</Text>
        <Group gap="xs" wrap="wrap">
          <Button variant="default" onClick={onFallback}>
            {COPY.questionFallback}
          </Button>
        </Group>
      </Stack>
    </Alert>
  );
}
