/**
 * One Inbox card: unread dot, who did it, the sentence, what it is about, and its one button; the
 * "Terlambat" card adds its three actions and the missed due date (H-C10).
 */
import { Avatar, Box, Button, Group, Paper, Stack, Text } from '@mantine/core';
import { FiBell } from 'react-icons/fi';
import { Link } from 'react-router';
import { MemberAvatar } from '~/components/ui/MemberAvatar';
import { useLocale, useT } from '~/i18n';
import type { InboxItem } from '~/lib/inbox-api';
import { contextLine, detailLines, headlineOf, type InboxClock } from '~/lib/inbox-view';
import { OverdueActions } from './OverdueActions';
import { isOverdueCard, overdueLine } from './overdue.view';

export type InboxCardProps = {
  item: InboxItem;
  clock: InboxClock;
  /** The card's link was used: the page marks it read. */
  onOpen: (item: InboxItem) => void;
};

/** Width and height in px; Mantine's `w`/`h` scale them with the user's text size. */
const DOT_SIZE = 8;

/** A dot with a spoken label, so "unread" is not carried by colour alone. */
function UnreadDot({ unread }: { unread: boolean }) {
  const copy = useT('inbox');
  return (
    <Box
      component="span"
      {...(unread ? { role: 'img', 'aria-label': copy.unread } : { 'aria-hidden': true })}
      w={DOT_SIZE}
      h={DOT_SIZE}
      // Drops the dot onto the headline's line rather than the top of the card.
      mt="md"
      flex="0 0 auto"
      bdrs="50%"
      bg={unread ? 'var(--mantine-primary-color-filled)' : 'transparent'}
    />
  );
}

function CardButtons({ item, onOpen }: InboxCardProps) {
  // An unknown kind has no label and nowhere to go, so it gets no button instead of a dead one.
  if (!item.button) return null;
  // Next to the three overdue actions the link is the quiet one, so "Sudah selesai" leads.
  const quiet = isOverdueCard(item);
  return (
    <Button
      component={Link}
      to={item.href}
      prefetch="intent"
      // Mobile: the button takes the full width under the text; desktop: it sits at the right edge.
      flex={{ base: 1, sm: 'none' }}
      variant={quiet ? 'subtle' : item.lane === 'action' ? 'filled' : 'default'}
      onClick={() => onOpen(item)}
    >
      {item.button}
    </Button>
  );
}

export function InboxCard(props: InboxCardProps) {
  const { item } = props;
  const locale = useLocale();
  // The clock carries the reader's language into the pure view helpers.
  const clock = { ...props.clock, locale };
  const due = isOverdueCard(item) ? overdueLine(item, clock) : null;
  const lines = due ? [...detailLines(item, clock), due] : detailLines(item, clock);
  return (
    <Paper withBorder p="sm" component="article" aria-label={headlineOf(item, locale)}>
      <Group justify="space-between" wrap="wrap" gap="sm" align="center">
        <Group gap="sm" wrap="nowrap" align="flex-start" miw={0} flex="1 1 280px">
          <UnreadDot unread={!item.read} />
          {item.actor ? (
            <MemberAvatar name={item.actor.name} image={item.actor.image} size="md" />
          ) : (
            <Avatar radius="xl" size="md" color="gray" aria-hidden>
              <FiBell size="1.25em" />
            </Avatar>
          )}
          <Stack gap={4} miw={0}>
            <Text fw={700}>{headlineOf(item, locale)}</Text>
            {lines.map((line) => (
              <Text key={line} size="sm" lineClamp={2}>
                {line}
              </Text>
            ))}
            <Text size="xs" c="dimmed">
              {contextLine(item, clock)}
            </Text>
          </Stack>
        </Group>
        <Group gap="xs" wrap="wrap" w={{ base: '100%', sm: 'auto' }} justify="flex-end">
          {isOverdueCard(item) && <OverdueActions item={item} clock={clock} />}
          <CardButtons {...props} />
        </Group>
      </Group>
    </Paper>
  );
}
