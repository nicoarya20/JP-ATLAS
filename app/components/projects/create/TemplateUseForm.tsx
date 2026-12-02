/**
 * "Pakai template" instantiate form (plan §5.1): start date (the offset baseline), due date
 * (suggested from the template's plan, QC-07), priority and other optional overrides.
 */
import { Button, Group, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import type { IsoDate } from '@server/metrics/types';
import { PROJECT_PRIORITIES, type ProjectPriority } from '@server/pm/enums';
import { PROJECT_NAME_MAX } from '@server/project/project.limits';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { MemberPicker, type PickedMember } from '~/components/projects/MemberPicker';
import { useT } from '~/i18n';
import { PRIORITY_LABELS } from '~/lib/pm-labels';
import {
  fetchTemplate,
  type TemplateListItem,
  templateKeys,
  type UseTemplateInput,
} from '~/lib/project-templates-api';
import { dueBeforeStart, suggestedDue, templateSpanDays } from './template-due';

const DATE_FORMAT = 'D MMMM YYYY';
/** Same default the server applies to a project created without one; shown so the field is never blank. */
export const DEFAULT_TEMPLATE_PRIORITY: ProjectPriority = 'medium';
const PRIORITY_OPTIONS = PROJECT_PRIORITIES.map((p) => ({
  value: p,
  label: PRIORITY_LABELS[p].label,
}));

type Props = {
  template: TemplateListItem;
  today: IsoDate;
  creator: { id: string; name: string };
  submitting: boolean;
  onSubmit: (input: UseTemplateInput) => void;
  onCancel: () => void;
};

export function TemplateUseForm({
  template,
  today,
  creator,
  submitting,
  onSubmit,
  onCancel,
}: Props) {
  const { template: COPY } = useT('projectCreate');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState<string | null>(today);
  // Until the user edits Tenggat it follows the start date and the template's plan.
  const [dueEdited, setDueEdited] = useState<{ value: string | null } | null>(null);
  const [priority, setPriority] = useState<ProjectPriority>(DEFAULT_TEMPLATE_PRIORITY);
  const [members, setMembers] = useState<PickedMember[]>([]);
  const detail = useQuery({
    queryKey: templateKeys.detail(template.id),
    queryFn: () => fetchTemplate(template.id),
  });
  const span = templateSpanDays(detail.data);
  const dueDate = dueEdited ? dueEdited.value : suggestedDue(startDate, span);
  const dueError = dueBeforeStart(startDate, dueDate) ? COPY.dueBeforeStart : null;

  const submit = () => {
    if (!startDate || dueError) return;
    onSubmit({
      ...(name.trim() ? { name: name.trim() } : {}),
      startDate,
      dueDate,
      priority,
      members: members.map((m) => ({ userId: m.id, role: m.role })),
    });
  };

  return (
    <Stack gap="md">
      <Text fw={600}>{COPY.useFormTitle(template.name)}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <DateInput
          label={COPY.startDateLabel}
          description={COPY.startDateHint}
          valueFormat={DATE_FORMAT}
          withAsterisk
          value={startDate}
          onChange={(v) => setStartDate(v)}
        />
        <DateInput
          label={COPY.dueDateLabel}
          description={!dueEdited && span !== null ? COPY.dueDateSuggested(span) : COPY.dueDateHint}
          valueFormat={DATE_FORMAT}
          clearable
          minDate={startDate ?? undefined}
          value={dueDate}
          error={dueError}
          onChange={(v) => setDueEdited({ value: v })}
        />
      </SimpleGrid>
      <Select
        label={COPY.priorityLabel}
        data={PRIORITY_OPTIONS}
        allowDeselect={false}
        value={priority}
        onChange={(v) => v && setPriority(v as ProjectPriority)}
      />
      <TextInput
        label={COPY.nameOverrideLabel}
        maxLength={PROJECT_NAME_MAX}
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
      />
      <MemberPicker value={members} onChange={setMembers} creator={creator} />
      <Group justify="flex-end" gap="xs" wrap="wrap">
        <Button variant="default" onClick={onCancel} disabled={submitting}>
          {COPY.cancel}
        </Button>
        <Button onClick={submit} loading={submitting} disabled={!startDate || Boolean(dueError)}>
          {COPY.useSubmit}
        </Button>
      </Group>
    </Stack>
  );
}
