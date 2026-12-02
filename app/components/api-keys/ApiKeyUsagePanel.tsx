import {
  Alert,
  Badge,
  Box,
  Group,
  Paper,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Tooltip,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { FiAlertCircle, FiAlertTriangle } from 'react-icons/fi';
import { localeTag, useLocale, useT } from '~/i18n';
import type { ApiKeyUsage, UsageBreakdown } from '~/lib/api-keys-api';
import { useTimeFormat } from '~/lib/time-format';
import { countryFlag, countryName } from '~/lib/visits-format';
import { BreakdownPanel } from '../logs/BreakdownPanel';
import { TruncatedText } from '../logs/TruncatedText';

const SKELETON_KEYS = ['s0', 's1', 's2', 's3'];
const RECENT_LIMIT = 20;

/**
 * The 90-day sparkline is drawn by hand, so its geometry has no design-system equivalent: the
 * strip height, bar width/radius, and the floor that keeps a one-request day visible.
 */
const SPARKLINE_HEIGHT = 64;
const SPARKLINE_BAR_WIDTH = 10;
const SPARKLINE_BAR_RADIUS = 2;
const SPARKLINE_MIN_BAR_PERCENT = 6;

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Paper withBorder p="sm">
      <Text size="xs" c="dimmed" tt="uppercase" fw={600} lts={0.3}>
        {label}
      </Text>
      <Text fz={22} fw={700} lh={1.2}>
        {value}
      </Text>
      {hint && (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      )}
    </Paper>
  );
}

/** Simple bar strip of daily request counts (last 30 days); errors tinted red. */
function DailyBars({ daily }: { daily: UsageBreakdown['daily'] }) {
  const t = useT('apiKeys').usage;
  const nf = new Intl.NumberFormat(localeTag(useLocale()));
  if (daily.length === 0)
    return (
      <Text size="sm" c="dimmed">
        {t.noRequests90}
      </Text>
    );
  const max = Math.max(...daily.map((d) => d.count), 1);
  return (
    <Group
      gap={4}
      align="flex-end"
      wrap="nowrap"
      h={SPARKLINE_HEIGHT}
      style={{
        // Mantine has no `overflowX` prop: the table scrolls sideways rather than widening the page
        // (CLAUDE.md mobile §2).
        overflowX: 'auto',
      }}
    >
      {daily.map((d) => (
        <Tooltip
          key={d.day}
          label={t.dayTooltip(d.day, nf.format(d.count), nf.format(d.errors))}
          withArrow
        >
          <Box
            w={SPARKLINE_BAR_WIDTH}
            flex="0 0 auto"
            h={`${Math.max(SPARKLINE_MIN_BAR_PERCENT, (d.count / max) * 100)}%`}
            bdrs={SPARKLINE_BAR_RADIUS}
            bg={d.errors > 0 ? 'danger.5' : 'atlas.5'}
          />
        </Tooltip>
      ))}
    </Group>
  );
}

function statusColor(s: number): string {
  if (s >= 500) return 'red';
  if (s >= 400) return 'orange';
  return 'teal';
}

const pct = (r: number) => `${Math.round(r * 100)}%`;

/** Usage tab of the detail drawer: headline numbers, daily bars, top-N lists, recent calls. */
export function ApiKeyUsagePanel({
  keyId,
  fetchUsage,
}: {
  keyId: string;
  fetchUsage: (id: string) => Promise<ApiKeyUsage>;
}) {
  const { dateTime: formatDateTime, relative: formatRelative } = useTimeFormat();
  const t = useT('apiKeys').usage;
  const nf = new Intl.NumberFormat(localeTag(useLocale()));
  const q = useQuery({
    queryKey: ['api-key-usage', keyId],
    queryFn: () => fetchUsage(keyId),
    staleTime: 15_000,
  });
  if (q.isPending)
    return (
      <Stack gap="sm">
        {SKELETON_KEYS.map((k) => (
          <Skeleton key={k} h={72} radius="md" />
        ))}
      </Stack>
    );
  if (q.isError)
    return (
      <Alert color="red" icon={<FiAlertCircle size={16} />} title={t.loadFailed}>
        {(q.error as Error).message}
      </Alert>
    );
  const { summary, breakdown, recent, anomalies } = q.data;
  const total30d = breakdown.daily.reduce((a, d) => a + d.count, 0);
  return (
    <Stack gap="md">
      {anomalies.newCountries.length > 0 && (
        <Alert
          color="yellow"
          variant="light"
          icon={<FiAlertTriangle size={16} />}
          title={t.newCountriesTitle}
        >
          {t.newCountries(anomalies.newCountries.map((c) => countryName(c)).join(', '))}
        </Alert>
      )}
      {anomalies.errorSpike && (
        <Alert
          color="orange"
          variant="light"
          icon={<FiAlertTriangle size={16} />}
          title={t.errorSpikeTitle}
        >
          {t.errorSpike(pct(anomalies.errorSpike.rate24h), pct(anomalies.errorSpike.rate7d))}
        </Alert>
      )}
      <SimpleGrid cols={2} spacing="sm">
        <Tile label={t.total} value={nf.format(summary.total)} hint={t.totalHint} />
        <Tile
          label={t.last24h}
          value={nf.format(summary.last24h)}
          hint={t.in7d(nf.format(summary.last7d))}
        />
        <Tile label={t.errors24h} value={nf.format(summary.errors24h)} hint={t.errorsHint} />
        <Tile label={t.average} value={`${nf.format(summary.avgMs)} ms`} hint={t.averageHint} />
      </SimpleGrid>
      <Paper withBorder p="md">
        <Text size="xs" c="dimmed" tt="uppercase" fw={600} lts={0.3} mb="sm">
          {t.daily}
        </Text>
        <DailyBars daily={breakdown.daily} />
      </Paper>
      <BreakdownPanel
        title={t.topEndpoints}
        items={breakdown.endpoints}
        total={total30d}
        render={(k) => k ?? '—'}
        mono
      />
      <BreakdownPanel
        title={t.topIps}
        items={breakdown.ips}
        total={total30d}
        render={(k) => k ?? t.unknown}
        mono
      />
      <BreakdownPanel
        title={t.countries}
        items={breakdown.countries}
        total={total30d}
        render={(k) => (k ? `${countryFlag(k)} ${countryName(k)}` : t.unknown)}
      />
      <Paper
        withBorder
        style={{
          // Mantine has no `overflow` prop: this clips the table to the card's rounded corners.
          overflow: 'hidden',
        }}
      >
        <Text size="xs" c="dimmed" tt="uppercase" fw={600} lts={0.3} p="sm" pb={4}>
          {t.recent}
        </Text>
        {recent.length === 0 ? (
          <Text size="sm" c="dimmed" p="sm" pt={0}>
            {t.noneRecorded}
          </Text>
        ) : (
          <Table fz="xs" verticalSpacing={6} highlightOnHover>
            <Table.Tbody>
              {recent.slice(0, RECENT_LIMIT).map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td w={54}>
                    <Badge size="xs" variant="light" color={statusColor(r.status)}>
                      {r.status}
                    </Badge>
                  </Table.Td>
                  <Table.Td maw={0}>
                    <TruncatedText ff="monospace" size="xs">
                      {`${r.method} ${r.path}`}
                    </TruncatedText>
                    <Text size="xs" c="dimmed">
                      {r.ip ?? '—'}
                      {r.country ? ` · ${countryFlag(r.country)} ${r.country}` : ''}
                      {r.durationMs != null ? ` · ${r.durationMs} ms` : ''}
                    </Text>
                  </Table.Td>
                  <Table.Td w={92} ta="right">
                    <Tooltip label={formatDateTime(r.createdAt)} withArrow>
                      <Text
                        size="xs"
                        c="dimmed"
                        style={{
                          // Mantine has no `whiteSpace` prop; a relative timestamp must stay on one line.
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatRelative(r.createdAt)}
                      </Text>
                    </Tooltip>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Paper>
    </Stack>
  );
}
