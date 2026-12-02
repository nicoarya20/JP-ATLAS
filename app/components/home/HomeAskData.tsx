import { Button, Group, Progress, Stack, Text } from '@mantine/core';
import type { AskAnswer, Widget } from '@server/home/home.dto';
import { useState } from 'react';
import { useT } from '~/i18n';
import { HomeSection, type Retry } from './HomeSection';

function Answer({ answer }: { answer: AskAnswer }) {
  return (
    <Stack gap="xs" aria-live="polite">
      <Text size="sm">{answer.answer}</Text>
      {answer.bars.map((b) => (
        <Group key={b.label} gap="sm" wrap="nowrap">
          {/* A fixed basis lines the labels up into a column; `miw={0}` lets `truncate` bite. */}
          <Text size="sm" truncate flex="0 0 7.5rem" miw={0}>
            {b.label}
          </Text>
          <Progress value={b.pct} color="ok" flex={1} aria-label={`${b.label} ${b.display}`} />
          <Text size="sm" fw={600} ta="right" flex="0 0 4.5rem">
            {b.display}
          </Text>
        </Group>
      ))}
    </Stack>
  );
}

/**
 * "Ask Data": a few fixed questions, answered from the viewer's real project data. There is no
 * free-text box on purpose: nothing behind it could answer an arbitrary question honestly.
 */
export function HomeAskData({ widget, retry }: { widget: Widget<AskAnswer[]>; retry: Retry }) {
  const t = useT('home');
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <HomeSection title={t.ask.title} subtitle={t.ask.subtitle} widget={widget} retry={retry}>
      {(answers) => {
        const shown = answers.find((a) => a.key === picked) ?? answers[0];
        return (
          <>
            <Stack gap="xs" role="group" aria-label={t.ask.list}>
              {answers.map((a) => (
                <Button
                  key={a.key}
                  variant={a.key === shown?.key ? 'light' : 'default'}
                  aria-pressed={a.key === shown?.key}
                  onClick={() => setPicked(a.key)}
                  // A long question wraps onto more lines instead of being cut off on a phone; the
                  // button keeps its normal height when the text fits on one line.
                  styles={{
                    root: {
                      height: 'auto',
                      minHeight: 'var(--button-height)',
                      paddingBlock: 'var(--mantine-spacing-xs)',
                    },
                    label: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
                  }}
                >
                  {a.question}
                </Button>
              ))}
            </Stack>
            {shown && <Answer answer={shown} />}
            <Text size="xs" c="dimmed">
              {t.ask.note}
            </Text>
          </>
        );
      }}
    </HomeSection>
  );
}
