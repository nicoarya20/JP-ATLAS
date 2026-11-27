/**
 * Body of the task detail page (audit D-01): content on the left (8 of 12) and the facts panel on
 * the right (4 of 12) from `md` up; one column below it, facts first as before, so a phone still
 * reads who works on the task and when it is due before the description.
 */
import { Grid } from '@mantine/core';
import type { ReactNode } from 'react';

type Props = { facts: ReactNode; children: ReactNode };

export function TaskDetailLayout({ facts, children }: Props) {
  return (
    <Grid gap="lg">
      {/* Facts first in the markup, so the phone order and the reading order agree; from md the
          `order` moves the panel to the right without changing what a screen reader meets first. */}
      <Grid.Col span={{ base: 12, md: 4 }} order={{ base: 1, md: 2 }}>
        {facts}
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 8 }} order={{ base: 2, md: 1 }}>
        {children}
      </Grid.Col>
    </Grid>
  );
}
