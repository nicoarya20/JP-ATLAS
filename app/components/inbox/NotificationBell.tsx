/**
 * The bell in the shell: a link to the Inbox with the number of open "Perlu Anda tanggapi" cards,
 * or a dot when only unread "Kabar terbaru" waits (QC-08); the accessible name says which.
 */
import { ActionIcon, Indicator, Tooltip } from '@mantine/core';
import { FiBell } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import { INBOX_PATH } from '~/lib/inbox-api';
import { bellMark } from './bell.view';

export { bellLabel } from './bell.view';

/** Diameter of the news dot; smaller than the number badge so the two read differently. */
const DOT_SIZE = 10;
const COUNT_SIZE = 18;

export function NotificationBell({
  count,
  infoUnread = 0,
}: {
  count: number;
  infoUnread?: number;
}) {
  const BELL_COPY = useT('inbox').bell;
  const mark = bellMark({ action: count, infoUnread });
  const name = BELL_COPY.label(count, infoUnread);
  return (
    <Tooltip label={name} withArrow>
      <Indicator
        label={mark.kind === 'count' ? mark.label : undefined}
        disabled={mark.kind === 'none'}
        // Red is for "needs your answer"; the news dot keeps the quieter accent colour.
        color={mark.kind === 'count' ? 'red' : undefined}
        size={mark.kind === 'dot' ? DOT_SIZE : COUNT_SIZE}
        offset={mark.kind === 'dot' ? 8 : 6}
        inline
      >
        <ActionIcon
          component={Link}
          to={INBOX_PATH}
          prefetch="intent"
          variant="subtle"
          color="gray"
          aria-label={name}
        >
          <FiBell size="1.25em" aria-hidden />
        </ActionIcon>
      </Indicator>
    </Tooltip>
  );
}
