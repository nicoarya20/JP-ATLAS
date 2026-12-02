/**
 * "Ubah" on one meeting outcome (05-events #9 #18): its words, its kind, and for a task who does it
 * and by when. Both may be cleared ("Isi dulu" again). The sentence of the minutes it came from is
 * shown read-only, so the reviewer can check the AI against the source. Only changed fields are sent.
 */
import { Button, Group, Modal, Select, Stack, Text, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { MEETING_OUTCOME_TASK_TEXT_MAX, MEETING_OUTCOME_TEXT_MAX } from '@server/ai/meeting.limits';
import { EVENT_OUTCOME_KINDS, type EventOutcomeKind } from '@server/pm/enums';
import { useState } from 'react';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { CANCEL_LABEL } from '~/components/ui/confirmAction';
import { DEFAULT_LOCALE, type Locale, NAMESPACES, useLocale, useT } from '~/i18n';
import type { PersonRef } from '~/lib/events-api';
import type { OutcomeView, PatchOutcomeInput } from '~/lib/events-outcomes-api';

const DATE_FORMAT = 'D MMMM YYYY';

export type OutcomeValues = {
  text: string;
  kind: EventOutcomeKind;
  assigneeId: string | null;
  dueDate: string | null;
};

export const valuesOf = (item: OutcomeView): OutcomeValues => ({
  text: item.text,
  kind: item.kind,
  assigneeId: item.assignee?.id ?? null,
  dueDate: item.dueDate,
});

/** The error under the text box, or null; a task title is shorter than the other kinds. */
export function textProblem(
  values: Pick<OutcomeValues, 'text' | 'kind'>,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  const M = NAMESPACES.eventOutcomes[locale].messages;
  const text = values.text.trim();
  if (!text) return M.emptyText;
  const max = values.kind === 'task' ? MEETING_OUTCOME_TASK_TEXT_MAX : MEETING_OUTCOME_TEXT_MAX;
  return text.length > max ? M.textTooLong(max) : null;
}

/** Only what changed; an empty object means there is nothing to save. */
export function changedFields(item: OutcomeView, values: OutcomeValues): PatchOutcomeInput {
  const before = valuesOf(item);
  const patch: PatchOutcomeInput = {};
  if (values.text.trim() !== before.text) patch.text = values.text.trim();
  if (values.kind !== before.kind) patch.kind = values.kind;
  if (values.assigneeId !== before.assigneeId) patch.assigneeId = values.assigneeId;
  if (values.dueDate !== before.dueDate) patch.dueDate = values.dueDate;
  return patch;
}

type FormProps = {
  item: OutcomeView;
  assignees: PersonRef[];
  onClose: () => void;
  onSave: (patch: PatchOutcomeInput) => Promise<boolean>;
};

function OutcomeEditForm({ item, assignees, onClose, onSave }: FormProps) {
  const C = useT('eventOutcomes').outcomes;
  const locale = useLocale();
  const KIND_COPY = useT('eventOutcomes').kind;
  const KIND_OPTIONS = EVENT_OUTCOME_KINDS.map((k) => ({ value: k, label: KIND_COPY[k] }));
  const [values, setValues] = useState<OutcomeValues>(() => valuesOf(item));
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const problem = textProblem(values, locale);
  // The current assignee stays choosable even when they left the project since.
  const people =
    item.assignee && !assignees.some((p) => p.id === item.assignee?.id)
      ? [item.assignee, ...assignees]
      : assignees;
  const submit = async () => {
    setTried(true);
    if (problem) return;
    const patch = changedFields(item, values);
    if (Object.keys(patch).length === 0) return onClose();
    setSaving(true);
    const ok = await onSave(patch);
    setSaving(false);
    if (ok) onClose();
  };
  const set = (part: Partial<OutcomeValues>) => setValues((v) => ({ ...v, ...part }));
  return (
    <Stack gap="sm">
      <Select
        label={C.fieldKind}
        data={KIND_OPTIONS}
        value={values.kind}
        onChange={(kind) => kind && set({ kind: kind as EventOutcomeKind })}
        allowDeselect={false}
      />
      <TextInput
        label={values.kind === 'task' ? C.fieldText : C.fieldTextOther}
        value={values.text}
        onChange={(e) => set({ text: e.currentTarget.value })}
        error={tried ? problem : null}
        required
        data-autofocus
      />
      {values.kind === 'task' && (
        <>
          <Select
            label={C.fieldAssignee}
            placeholder={C.fieldAssigneePlaceholder}
            description={
              !values.assigneeId && item.assigneeHeard ? C.heard(item.assigneeHeard) : undefined
            }
            data={people.map((p) => ({ value: p.id, label: p.name }))}
            value={values.assigneeId}
            onChange={(assigneeId) => set({ assigneeId })}
            searchable
            clearable
            nothingFoundMessage={C.noAssignee}
          />
          <DateInput
            label={C.fieldDue}
            placeholder={C.fieldDuePlaceholder}
            valueFormat={DATE_FORMAT}
            value={values.dueDate}
            onChange={(dueDate) => set({ dueDate })}
            clearable
          />
        </>
      )}
      {item.evidenceQuote && (
        <Stack gap={4}>
          <Text size="sm" fw={600}>
            {C.evidence}
          </Text>
          <Text size="sm" c="dimmed" style={WRAP_PRE_ANYWHERE}>
            “{item.evidenceQuote}”
          </Text>
        </Stack>
      )}
      <Group justify="flex-end" gap="xs" wrap="wrap">
        <Button variant="default" onClick={onClose} disabled={saving}>
          {CANCEL_LABEL}
        </Button>
        <Button onClick={() => void submit()} loading={saving}>
          {C.save}
        </Button>
      </Group>
    </Stack>
  );
}

type Props = Omit<FormProps, 'item'> & { item: OutcomeView | null };

/** The dialog; the form inside is keyed by the outcome so each opening starts from its values. */
export function OutcomeEditModal({ item, ...rest }: Props) {
  const C = useT('eventOutcomes').outcomes;
  return (
    <Modal opened={item !== null} onClose={rest.onClose} title={C.editTitle}>
      {item && <OutcomeEditForm key={item.id} item={item} {...rest} />}
    </Modal>
  );
}
