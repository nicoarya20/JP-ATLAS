/**
 * Pengaturan › Pengaturan tim (P9 §4 urut 4, M09): only a link. The team's defaults live under
 * /dashboard/settings; `/app/settings` stays about yourself. Shown when the loader says
 * `flags.canManageTeam`, so the page never compares a role.
 */
import { Button, Paper, Stack, Text } from '@mantine/core';
import { FiArrowRight } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';

/** The Pemberitahuan tab of the Admin settings page, opened directly. */
export const TEAM_SETTINGS_PATH = '/dashboard/settings?tab=pemberitahuan';

export function TeamSettingsCard() {
  const COPY = useT('account').teamSettings;
  return (
    <Paper withBorder p={{ base: 'md', md: 'lg' }}>
      <Stack gap="sm" align="flex-start">
        <Text size="sm" c="dimmed">
          {COPY.body}
        </Text>
        <Button
          component={Link}
          to={TEAM_SETTINGS_PATH}
          variant="light"
          w={{ base: '100%', sm: 'auto' }}
          rightSection={<FiArrowRight size="1.25em" aria-hidden />}
        >
          {COPY.link}
        </Button>
      </Stack>
    </Paper>
  );
}
