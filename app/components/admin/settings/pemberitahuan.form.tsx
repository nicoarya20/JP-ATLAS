/**
 * The form of Pengaturan › Pemberitahuan (M09), without fetching: two default switches and the
 * reminder list new events start with. Kept apart from the panel so a DOM test can drive it.
 */
import { Button, Checkbox, Group, Stack, Switch, Text } from '@mantine/core';
import { EVENT_REMINDERS_MAX } from '@server/event/events.dto';
import { sortReminders } from '@server/settings-notification-defaults.choices';
import { useState } from 'react';
import { SettingRow, SettingsCard } from '~/components/settings/SettingsParts';
import { EVENT_FORM_COPY } from '~/lib/event-form.copy';
import { TEAM_NOTIFICATIONS_COPY as COPY } from './pemberitahuan.copy';

/** What `GET /api/settings/team-notifications` answers. */
export type TeamNotifications = {
  news: boolean;
  eventReminder: boolean;
  eventReminderMinutes: number[];
  choices: number[];
};
export type TeamNotificationsInput = Omit<TeamNotifications, 'choices'>;

type Props = {
  initial: TeamNotifications;
  saving: boolean;
  onSave: (next: TeamNotificationsInput) => void;
};

const sameList = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((m, i) => m === b[i]);

export function TeamNotificationsForm({ initial, saving, onSave }: Props) {
  const [news, setNews] = useState(initial.news);
  const [eventReminder, setEventReminder] = useState(initial.eventReminder);
  const [minutes, setMinutes] = useState(sortReminders(initial.eventReminderMinutes));
  const full = minutes.length >= EVENT_REMINDERS_MAX;
  const dirty =
    news !== initial.news ||
    eventReminder !== initial.eventReminder ||
    !sameList(minutes, sortReminders(initial.eventReminderMinutes));

  const toggle = (label: string, checked: boolean, set: (v: boolean) => void) => (
    <Group gap="xs" wrap="nowrap">
      <Text size="sm" fw={600}>
        {checked ? COPY.on : COPY.off}
      </Text>
      <Switch aria-label={label} checked={checked} onChange={(e) => set(e.currentTarget.checked)} />
    </Group>
  );

  return (
    <Stack gap="lg">
      <SettingsCard title={COPY.switchesTitle} description={COPY.switchesDescription}>
        <SettingRow
          label={COPY.news}
          description={COPY.newsHint}
          control={toggle(COPY.news, news, setNews)}
        />
        <SettingRow
          label={COPY.eventReminder}
          description={COPY.eventReminderHint}
          control={toggle(COPY.eventReminder, eventReminder, setEventReminder)}
        />
      </SettingsCard>

      <SettingsCard title={COPY.remindersTitle} description={COPY.remindersDescription}>
        <Checkbox.Group
          label={COPY.remindersLabel}
          description={
            minutes.length === 0 ? COPY.remindersNone : COPY.remindersMax(EVENT_REMINDERS_MAX)
          }
          value={minutes.map(String)}
          onChange={(picked) => setMinutes(sortReminders(picked.map(Number)))}
        >
          <Group mt="xs" gap="md" wrap="wrap">
            {initial.choices.map((m) => (
              <Checkbox
                key={m}
                value={String(m)}
                label={EVENT_FORM_COPY.reminderLabel(m)}
                // At the cap only the boxes already ticked stay usable, so a sixth can never be sent.
                disabled={full && !minutes.includes(m)}
              />
            ))}
          </Group>
        </Checkbox.Group>
      </SettingsCard>

      <Group justify="flex-end" gap="xs" wrap="wrap">
        <Button
          onClick={() => onSave({ news, eventReminder, eventReminderMinutes: minutes })}
          loading={saving}
          disabled={!dirty || saving}
        >
          {COPY.save}
        </Button>
      </Group>
    </Stack>
  );
}
