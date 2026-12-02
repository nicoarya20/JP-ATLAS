/**
 * The event form as drawn: stage 1 (judul, waktu, lokasi, peserta) always, stage 2 behind
 * "Tambahkan rincian", then Batal and Simpan. It holds no state of its own so a test can render any
 * moment of the form; `EventForm` owns the values, the stage, the request and the redirect.
 * `locked` switches it to edit mode: the two fields the PATCH route refuses are read out instead
 * of being offered (`EventFormLocked.tsx`), and the submit button says "Simpan perubahan".
 */
import { Alert, Box, Button, Group, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import type { UseFormReturnType } from '@mantine/form';
import { EVENT_LOCATION_TEXT_MAX, EVENT_TITLE_MAX } from '@server/event/events.dto';
import type { MouseEvent } from 'react';
import { FiAlertCircle, FiChevronDown, FiChevronUp } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import {
  DEFAULT_DURATION_MINUTES,
  type EventFormValues,
  endDayOf,
  type ProjectOption,
  showsEndDate,
} from '~/lib/event-form';
import { addMinutes } from '~/lib/events-time';
import { EventFormDetails } from './EventFormDetails';
import { type EventFormLocked, LockedParticipants } from './EventFormLocked';
import { ParticipantPicker } from './ParticipantPicker';

export const EVENT_DATE_FORMAT = 'D MMMM YYYY';
/** Marks the four fields of stage 1, so a test (and a reader) can count exactly what opens first. */
const field = (name: string) => ({ 'data-event-field': name });

type Props = {
  form: UseFormReturnType<EventFormValues>;
  projects: readonly ProjectOption[];
  /** Whether stage 2 is open. */
  more: boolean;
  onToggleMore: () => void;
  saving: boolean;
  /** The sentence for a refused save; field messages sit on their own fields. */
  serverError: string | null;
  cancelTo: string;
  /** Edit mode: Batal goes back through history instead of pushing the detail again. */
  onCancelClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
  /** Set in edit mode: project and guests are read out, and the submit button changes its label. */
  locked?: EventFormLocked;
  /** Called by the native submit; `EventForm` passes `form.onSubmit(...)`. */
  onSubmit: (e?: React.FormEvent<HTMLFormElement>) => void;
};

export function EventFormView({
  form,
  projects,
  more,
  onToggleMore,
  saving,
  serverError,
  cancelTo,
  onCancelClick,
  locked,
  onSubmit,
}: Props) {
  const COPY = useT('eventForm').form;
  const startProps = form.getInputProps('startTime');
  // Picking the start time fills an empty end time an hour later, so most events need one tap less.
  const onStart = (e: React.ChangeEvent<HTMLInputElement>) => {
    startProps.onChange(e);
    if (form.values.endTime === '') {
      const end = addMinutes(e.currentTarget.value, DEFAULT_DURATION_MINUTES);
      if (end) form.setFieldValue('endTime', end);
    }
  };
  const dateProps = form.getInputProps('date');
  // A start day moved past the chosen end day drops the end day: it falls back to the start day.
  const onDate = (value: string | null) => {
    dateProps.onChange(value);
    const endDate = form.values.endDate;
    if (endDate !== null && (value === null || endDate <= value))
      form.setFieldValue('endDate', null);
  };
  return (
    <form onSubmit={onSubmit} noValidate>
      <Stack gap="md">
        <TextInput
          label={COPY.title}
          placeholder={COPY.titlePlaceholder}
          withAsterisk
          maxLength={EVENT_TITLE_MAX}
          wrapperProps={field('title')}
          {...form.getInputProps('title')}
        />
        <Stack gap="md" {...field('when')}>
          <DateInput
            label={COPY.date}
            placeholder={COPY.datePlaceholder}
            valueFormat={EVENT_DATE_FORMAT}
            withAsterisk
            {...dateProps}
            onChange={onDate}
          />
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TimeInput label={COPY.startTime} withAsterisk {...startProps} onChange={onStart} />
            <TimeInput label={COPY.endTime} withAsterisk {...form.getInputProps('endTime')} />
          </SimpleGrid>
          {showsEndDate(form.values) && (
            <DateInput
              label={COPY.endDate}
              description={COPY.endDateHint}
              valueFormat={EVENT_DATE_FORMAT}
              minDate={form.values.date ?? undefined}
              value={endDayOf(form.values)}
              onChange={(value) =>
                form.setFieldValue('endDate', value && value !== form.values.date ? value : null)
              }
              error={form.errors.endDate}
            />
          )}
        </Stack>
        <TextInput
          label={COPY.location}
          description={COPY.locationHint}
          placeholder={COPY.locationPlaceholder}
          maxLength={EVENT_LOCATION_TEXT_MAX}
          wrapperProps={field('location')}
          {...form.getInputProps('location')}
        />
        {locked ? (
          <LockedParticipants participants={locked.participants} />
        ) : (
          <ParticipantPicker
            value={form.values.participantIds}
            onChange={(ids) => form.setFieldValue('participantIds', ids)}
            projectId={form.values.projectId}
            error={form.errors.participantIds as string | undefined}
            wrapperProps={field('participants')}
          />
        )}
        {more ? (
          <EventFormDetails form={form} projects={projects} locked={locked} />
        ) : (
          <Text size="sm" c="dimmed">
            {COPY.autoDefaults}
          </Text>
        )}
        <Box>
          <Button
            variant="subtle"
            data-testid="event-more-toggle"
            aria-expanded={more}
            aria-controls="event-form-details"
            onClick={onToggleMore}
            leftSection={
              more ? (
                <FiChevronUp size="1.25em" aria-hidden />
              ) : (
                <FiChevronDown size="1.25em" aria-hidden />
              )
            }
          >
            {more ? COPY.hideMore : COPY.showMore}
          </Button>
        </Box>
        {serverError && (
          <Alert color="danger" role="alert" icon={<FiAlertCircle size="1.25em" aria-hidden />}>
            {serverError}
          </Alert>
        )}
        <Group justify="flex-end" gap="xs" wrap="wrap">
          <Button component={Link} to={cancelTo} onClick={onCancelClick} variant="default">
            {COPY.cancel}
          </Button>
          <Button type="submit" loading={saving}>
            {locked ? COPY.saveEdit : COPY.save}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
