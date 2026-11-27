/**
 * The "Geser tenggat" dialog of a "Terlambat" card (H-C10): a new due date (today or later, typed or
 * picked) and a reason, which becomes a comment on the task. Stays open on failure so nothing typed is lost.
 */
import { Button, Group, Stack, Text, Textarea } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { modals } from '@mantine/modals';
import type { IsoDate } from '@server/metrics/types';
import { useState } from 'react';
import { CANCEL_LABEL } from '~/components/ui/confirmAction';
import { OVERDUE_COPY, RESCHEDULE_REASON_MAX } from './overdue.copy';
import { type RescheduleProblems, type RescheduleValues, rescheduleProblems } from './overdue.view';
import type { RescheduleInput } from './useOverdueActions';

const DATE_FORMAT = 'D MMMM YYYY';
const NO_PROBLEMS: RescheduleProblems = { dueDate: null, reason: null };

type Props = {
  today: IsoDate;
  /** Runs the save; resolves `true` when it went through, so the dialog may close. */
  onSubmit: (input: RescheduleInput) => Promise<boolean>;
  onClose: () => void;
};

export function OverdueRescheduleForm({ today, onSubmit, onClose }: Props) {
  const [values, setValues] = useState<RescheduleValues>({ dueDate: null, reason: '' });
  const [problems, setProblems] = useState<RescheduleProblems>(NO_PROBLEMS);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const found = rescheduleProblems(values, today);
    setProblems(found);
    if (found.dueDate || found.reason || !values.dueDate) return;
    setLoading(true);
    const ok = await onSubmit({ dueDate: values.dueDate, reason: values.reason.trim() });
    setLoading(false);
    if (ok) onClose();
  };

  return (
    <Stack gap="sm">
      <Text size="sm">{OVERDUE_COPY.rescheduleBody}</Text>
      <DateInput
        label={OVERDUE_COPY.newDue}
        placeholder={OVERDUE_COPY.datePlaceholder}
        valueFormat={DATE_FORMAT}
        minDate={today}
        value={values.dueDate}
        onChange={(dueDate) => setValues((v) => ({ ...v, dueDate }))}
        error={problems.dueDate}
        required
        data-autofocus
      />
      <Textarea
        label={OVERDUE_COPY.reason}
        placeholder={OVERDUE_COPY.reasonPlaceholder}
        autosize
        minRows={2}
        maxLength={RESCHEDULE_REASON_MAX}
        value={values.reason}
        onChange={(e) => {
          const reason = e.currentTarget.value;
          setValues((v) => ({ ...v, reason }));
        }}
        error={problems.reason}
        required
      />
      <Group justify="flex-end" gap="xs" wrap="wrap">
        <Button variant="default" onClick={onClose} disabled={loading}>
          {CANCEL_LABEL}
        </Button>
        <Button loading={loading} onClick={() => void submit()}>
          {OVERDUE_COPY.rescheduleConfirm}
        </Button>
      </Group>
    </Stack>
  );
}

/** Opens the dialog; `onSubmit` is the card's reschedule mutation. */
export function openRescheduleModal(number: number, props: Omit<Props, 'onClose'>) {
  const id = modals.open({
    title: OVERDUE_COPY.rescheduleTitle(number),
    children: <OverdueRescheduleForm {...props} onClose={() => modals.close(id)} />,
  });
}
