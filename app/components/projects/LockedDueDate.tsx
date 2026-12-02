/**
 * The due date in "Ubah proyek" once it is set (KB-3, 27 Nov 2026): shown read-only, because it only
 * moves through "Perpanjang tenggat", which records the old date and the reason.
 */
import { Button, Stack, TextInput } from '@mantine/core';
import type { IsoDate } from '@server/metrics/types';
import { FiClock } from 'react-icons/fi';
import { formatCalendarDate } from '~/components/ui/DateText';
import { useLocale, useT } from '~/i18n';
import { openExtendDeadlineModal } from './summary/ExtendDeadlineModal';

type Props = {
  projectId: string;
  dueDate: IsoDate;
  /** From `canExtendDeadline`: false for a finished or canceled project, which keeps its date. */
  canExtend: boolean;
};

export function LockedDueDate({ projectId, dueDate, canExtend }: Props) {
  const locale = useLocale();
  const { edit: EDIT_COPY } = useT('projectParts');
  const { form: FORM_COPY } = useT('projects');
  const { extend: EXTEND_COPY } = useT('projectSummary');
  return (
    <Stack gap="xs">
      <TextInput
        label={FORM_COPY.dueDate}
        value={formatCalendarDate(dueDate, locale)}
        readOnly
        description={canExtend ? EDIT_COPY.dueLocked : EDIT_COPY.dueLockedClosed}
      />
      {canExtend && (
        <Button
          variant="light"
          leftSection={<FiClock size="1.25em" aria-hidden />}
          style={{ alignSelf: 'flex-start' }}
          onClick={() => openExtendDeadlineModal({ projectId, currentDue: dueDate })}
        >
          {EXTEND_COPY.open}
        </Button>
      )}
    </Stack>
  );
}
