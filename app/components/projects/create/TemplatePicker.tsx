/** "Pakai template": the caller's own templates, a card each; the empty state points to "Simpan sebagai template" on a project. */
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Paper,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { FiFileText, FiTrash2 } from 'react-icons/fi';
import { formatCalendarDate } from '~/components/ui/DateText';
import { EmptyState } from '~/components/ui/EmptyState';
import { useLocale, useT } from '~/i18n';
import { fetchTemplates, type TemplateListItem, templateKeys } from '~/lib/project-templates-api';
import { useProjectTemplates } from './useProjectTemplates';

type Props = {
  onPick: (template: TemplateListItem) => void;
};

function TemplateCard({
  item,
  onPick,
  onDelete,
  deleting,
}: {
  item: TemplateListItem;
  onPick: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const { template: COPY } = useT('projectCreate');
  const locale = useLocale();
  const SOURCE_LABEL: Record<TemplateListItem['source'], string> = {
    project: COPY.sourceProject,
    story: COPY.sourceStory,
    manual: COPY.sourceManual,
  };
  return (
    <Paper withBorder p="sm" radius="md">
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
        <Stack gap={4} style={{ minWidth: 0, flex: 1 }}>
          <Text fw={600} truncate>
            {item.name}
          </Text>
          <Group gap={6} wrap="wrap">
            <Badge size="sm" variant="light" color={item.source === 'manual' ? 'gray' : 'atlas'}>
              {SOURCE_LABEL[item.source]}
            </Badge>
            <Text size="xs" c="dimmed">
              {COPY.phaseCount(item.phaseCount)} · {COPY.taskCount(item.taskCount)}
            </Text>
          </Group>
          <Text size="xs" c="dimmed">
            {COPY.createdAt(formatCalendarDate(item.createdAt, locale))}
          </Text>
        </Stack>
        <ActionIcon
          variant="subtle"
          color="danger"
          aria-label={COPY.deleteButton}
          loading={deleting}
          onClick={onDelete}
          style={{ flexShrink: 0 }}
        >
          <FiTrash2 size="1.25em" aria-hidden />
        </ActionIcon>
      </Group>
      <Button fullWidth mt="sm" onClick={onPick}>
        {COPY.useButton}
      </Button>
    </Paper>
  );
}

export function TemplatePicker({ onPick }: Props) {
  const { template: COPY } = useT('projectCreate');
  const { data, isLoading } = useQuery({
    queryKey: templateKeys.list(''),
    queryFn: () => fetchTemplates(''),
  });
  const templates = useProjectTemplates();

  return (
    <Stack gap="md">
      <Title order={3}>{COPY.pickerTitle}</Title>
      {isLoading ? (
        <Stack gap="xs">
          <Skeleton height={100} radius="md" />
          <Skeleton height={100} radius="md" />
        </Stack>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={FiFileText}
          title={COPY.pickerEmpty}
          description={COPY.pickerEmptyHint}
          action={{ label: COPY.openProjects, to: '/app/projects' }}
        />
      ) : (
        <Stack gap="xs">
          {data.items.map((item) => (
            <TemplateCard
              key={item.id}
              item={item}
              onPick={() => onPick(item)}
              onDelete={() => templates.remove.confirm(item.id, item.name)}
              deleting={templates.remove.loading}
            />
          ))}
        </Stack>
      )}
    </Stack>
  );
}
