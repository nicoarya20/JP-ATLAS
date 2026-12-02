/**
 * The three buttons of a "Terlambat" card (H-C10): Sudah selesai, Geser tenggat, Minta bantuan.
 * Each shows `loading` while it runs and the others wait; the card leaves the list once the server closes it.
 */
import { Button } from '@mantine/core';
import { useT } from '~/i18n';
import type { InboxItem } from '~/lib/inbox-api';
import type { InboxClock } from '~/lib/inbox-view';
import { openRescheduleModal } from './OverdueRescheduleForm';
import { clockToday } from './overdue.view';
import { useOverdueActions } from './useOverdueActions';

export function OverdueActions({ item, clock }: { item: InboxItem; clock: InboxClock }) {
  const OVERDUE_COPY = useT('inbox').overdue;
  const { complete, reschedule, help, number } = useOverdueActions(item);
  const busy = complete.loading || reschedule.loading || help.loading;
  // Mobile: each button takes a full row under the text; desktop: they sit side by side.
  const width = { base: '100%', sm: 'auto' } as const;
  return (
    <>
      <Button
        w={width}
        loading={complete.loading}
        disabled={busy && !complete.loading}
        onClick={() => void complete.run(undefined)}
      >
        {OVERDUE_COPY.complete}
      </Button>
      <Button
        w={width}
        variant="default"
        loading={reschedule.loading}
        disabled={busy && !reschedule.loading}
        onClick={() =>
          openRescheduleModal(number, {
            today: clockToday(clock),
            onSubmit: async (input) => (await reschedule.run(input)).ok,
          })
        }
      >
        {OVERDUE_COPY.reschedule}
      </Button>
      <Button
        w={width}
        variant="default"
        loading={help.loading}
        disabled={busy && !help.loading}
        onClick={() => void help.run(undefined)}
      >
        {OVERDUE_COPY.help}
      </Button>
    </>
  );
}
