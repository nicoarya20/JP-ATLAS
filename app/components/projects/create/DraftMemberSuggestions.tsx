/**
 * "Usulan anggota" on the story review screen (QC-06): the people the story names, matched to
 * accounts by the server. Each row starts unticked; only a ticked row joins the project, with the
 * role chosen beside it (Anggota by default). Names that fit no account are listed as notes.
 */
import { Box, Checkbox, Group, Paper, Select, Stack, Text } from '@mantine/core';
import type { ProjectMemberRole } from '@server/pm/enums';
import { FiAlertCircle } from 'react-icons/fi';
import { MemberAvatar } from '~/components/ui/MemberAvatar';
import { useT } from '~/i18n';
import { memberRoleOptions } from '../member-roles';
import type { DraftSuggestion } from './project-draft.members';

type Props = {
  suggestions: DraftSuggestion[];
  unmatchedNames: string[];
  onPick: (id: string, picked: boolean) => void;
  onRole: (id: string, role: ProjectMemberRole) => void;
};

function SuggestionRow({
  s,
  onPick,
  onRole,
}: { s: DraftSuggestion } & Omit<Props, 'suggestions' | 'unmatchedNames'>) {
  const { story: COPY } = useT('projectCreate');
  const { memberRole } = useT('projects');
  const ROLE_OPTIONS = memberRoleOptions(memberRole);
  return (
    <Paper withBorder p="sm">
      <Group justify="space-between" gap="xs" wrap="wrap">
        <Group gap="sm" wrap="nowrap" miw={0} flex={1}>
          <Checkbox
            checked={s.picked}
            onChange={(e) => onPick(s.id, e.currentTarget.checked)}
            aria-label={COPY.addSuggestion(s.name)}
          />
          <MemberAvatar name={s.name} image={s.image} />
          <Stack gap={0} miw={0}>
            <Text size="sm" fw={500} truncate>
              {s.name}
            </Text>
            <Text size="xs" c="dimmed" truncate>
              {[s.jobTitle, COPY.mentionedAs(s.mentionedAs)].filter(Boolean).join(' · ')}
            </Text>
          </Stack>
        </Group>
        <Select
          aria-label={COPY.roleOf(s.name)}
          data={ROLE_OPTIONS}
          value={s.role}
          allowDeselect={false}
          disabled={!s.picked}
          onChange={(r) => r && onRole(s.id, r as ProjectMemberRole)}
          w="10rem"
        />
      </Group>
    </Paper>
  );
}

export function DraftMemberSuggestions({ suggestions, unmatchedNames, onPick, onRole }: Props) {
  const { story: COPY } = useT('projectCreate');
  if (suggestions.length === 0 && unmatchedNames.length === 0) return null;
  return (
    <Stack gap="xs">
      <Box>
        <Text fw={600} size="sm">
          {COPY.membersTitle}
        </Text>
        <Text size="xs" c="dimmed">
          {suggestions.length > 0 ? COPY.membersHint : COPY.noSuggestions}
        </Text>
      </Box>
      {suggestions.map((s) => (
        <SuggestionRow key={s.id} s={s} onPick={onPick} onRole={onRole} />
      ))}
      {unmatchedNames.map((name) => (
        <Group key={name} gap={6} wrap="nowrap" align="flex-start">
          <Text c="dimmed" lh={1} style={{ flexShrink: 0 }}>
            <FiAlertCircle size="1.25em" aria-hidden />
          </Text>
          <Text size="sm" c="dimmed">
            {COPY.unmatched(name)}
          </Text>
        </Group>
      ))}
    </Stack>
  );
}
