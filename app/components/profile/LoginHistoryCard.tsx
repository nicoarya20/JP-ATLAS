import { Box, Group, Stack, Text, Tooltip } from '@mantine/core';
import { localeTag, useLocale, useT } from '~/i18n';
import type { LoginRow } from '~/lib/login-logs-api';
import { methodMeta } from '~/lib/login-logs-api';
import { useTimeFormat } from '~/lib/time-format';
import { countryFlag, deviceSummary, locationLabel } from '~/lib/visits-format';
import { MethodBadge } from '../login-logs/LoginCells';
import { TruncatedText } from '../logs/TruncatedText';
import { SettingsCard } from '../settings/SettingsParts';

/** The user's own recent sign-ins so they can spot anything unfamiliar. */
export function LoginHistoryCard({ rows, total }: { rows: LoginRow[]; total: number }) {
  const t = useT('security').history;
  const locale = useLocale();
  const nf = new Intl.NumberFormat(localeTag(locale));
  const { dateTime: formatDateTime, relative: formatRelative } = useTimeFormat();
  return (
    <SettingsCard title={t.title} description={t.description(nf.format(total))}>
      {rows.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t.empty}
        </Text>
      ) : (
        <Stack gap="sm">
          {rows.map((l) => (
            <Group key={l.id} justify="space-between" wrap="nowrap" gap="xs">
              <Stack gap={0} miw={0} flex={1}>
                <Tooltip label={formatDateTime(String(l.createdAt))} withArrow openDelay={300}>
                  <Text size="sm" fw={500} lh={1.3}>
                    {formatRelative(String(l.createdAt))}
                  </Text>
                </Tooltip>
                <TruncatedText size="xs" c="dimmed" lh={1.3}>
                  {`${l.ip ?? '—'} · ${countryFlag(l.country)} ${locationLabel(l, locale)} · ${deviceSummary(l, locale)}`}
                </TruncatedText>
              </Stack>
              {/* A Tooltip needs one element that forwards a ref; Badge does not, so Box carries it. */}
              <Tooltip label={t.method(methodMeta(l.method, locale).label)} withArrow>
                <Box>
                  <MethodBadge method={l.method} size="xs" />
                </Box>
              </Tooltip>
            </Group>
          ))}
        </Stack>
      )}
    </SettingsCard>
  );
}
