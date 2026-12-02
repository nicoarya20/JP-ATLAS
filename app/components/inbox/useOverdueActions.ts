/**
 * The three writes of the "Terlambat" card (H-C10), each with `loading` and a toast. They use the
 * task routes every other screen uses, so the server closes the card itself; afterwards the Inbox
 * (lists, bell, badge) and the task caches reload.
 */
import { useQueryClient } from '@tanstack/react-query';
import { formatCalendarDate } from '~/components/ui/DateText';
import { notify } from '~/components/ui/notify';
import { useLocale, useT } from '~/i18n';
import { type InboxItem, inboxKeys, requestOverdueHelp } from '~/lib/inbox-api';
import { addComment, completeTask, taskKeys, updateTask } from '~/lib/tasks-api';
import { useApiMutation } from '~/lib/use-api-mutation';

/** The task a card points at, as the task routes take it, and the number its toasts name. */
export const overdueTarget = (item: InboxItem) => ({
  ref: item.ref.id,
  number: item.ref.number ?? 0,
});

export type RescheduleInput = { dueDate: string; reason: string };

export function useOverdueActions(item: InboxItem) {
  const OVERDUE_COPY = useT('inbox').overdue;
  const locale = useLocale();
  const client = useQueryClient();
  const { ref, number } = overdueTarget(item);
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: inboxKeys.all }),
      client.invalidateQueries({ queryKey: taskKeys.all }),
    ]);
  };

  const complete = useApiMutation({
    mutationFn: () => completeTask(ref),
    successMessage: OVERDUE_COPY.completeDone(number),
    errorTitle: OVERDUE_COPY.completeFailed,
    onSuccess: refresh,
  });

  const reschedule = useApiMutation({
    mutationFn: async ({ dueDate, reason }: RescheduleInput) => {
      await updateTask(ref, { dueDate });
      // The new date is saved already; a failed reason must not read as a failed move.
      try {
        await addComment(
          ref,
          OVERDUE_COPY.reasonComment(formatCalendarDate(dueDate, locale), reason),
        );
      } catch {
        // Reported, not swallowed: the user is told to write the reason again by hand.
        notify.error(OVERDUE_COPY.reasonFailedTitle, OVERDUE_COPY.reasonFailed);
      }
      return dueDate;
    },
    successMessage: (dueDate) => OVERDUE_COPY.rescheduleDone(formatCalendarDate(dueDate, locale)),
    errorTitle: OVERDUE_COPY.rescheduleFailed,
    onSuccess: refresh,
  });

  const help = useApiMutation({
    mutationFn: () => requestOverdueHelp(ref),
    successMessage: (r) => OVERDUE_COPY.helpDone(r.notified),
    errorTitle: OVERDUE_COPY.helpFailed,
    onSuccess: refresh,
  });

  return { complete, reschedule, help, number };
}
