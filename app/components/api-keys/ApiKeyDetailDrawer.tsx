import { Alert, Badge, Button, Divider, Drawer, Group, Stack, Tabs, Text } from '@mantine/core';
import { FiActivity, FiEdit2, FiInfo, FiRefreshCw, FiSlash, FiTrash2 } from 'react-icons/fi';
import { useLocale, useT } from '~/i18n';
import {
  type ApiKeyRow,
  type ApiKeyUsage,
  maskedKey,
  rateLimitLabel,
  statusMeta,
} from '~/lib/api-keys-api';
import { useTimeFormat } from '~/lib/time-format';
import { countryFlag } from '~/lib/visits-format';
import { Copyable, Field, Section } from '../logs/DetailParts';
import { UserCell } from '../logs/LogCells';
import { ExpiryCell, KeyStatusBadge, ScopeChips } from './ApiKeyCells';
import type { ApiKeyHandlers } from './ApiKeyTable';
import { ApiKeyUsagePanel } from './ApiKeyUsagePanel';

type Props = {
  keyRow: ApiKeyRow | null;
  onClose: () => void;
  soonDays: number;
  fetchUsage: (id: string) => Promise<ApiKeyUsage>;
  h: Pick<ApiKeyHandlers, 'busyId' | 'onEdit' | 'onToggle' | 'onRotate' | 'onRevoke' | 'onDelete'>;
};

/** Full metadata + usage for one key, with the same actions as the table menu. */
export function ApiKeyDetailDrawer({ keyRow: k, onClose, soonDays, fetchUsage, h }: Props) {
  const { dateTime: formatDateTime, relative: formatRelative } = useTimeFormat();
  const t = useT('apiKeys').drawer;
  const locale = useLocale();
  const gone = k?.status === 'revoked';
  const busy = k ? h.busyId === k.id : false;
  return (
    <Drawer
      opened={k !== null}
      onClose={onClose}
      position="right"
      size="lg"
      title={t.title}
      padding="md"
    >
      {k && (
        <Stack gap="md">
          <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
            <Stack gap={4} miw={0}>
              <Text
                fw={600}
                size="lg"
                lh={1.2}
                style={{
                  // Mantine has no `wordBreak` prop; a long identifier breaks instead of widening the row.
                  wordBreak: 'break-word',
                }}
              >
                {k.name}
              </Text>
              <Text size="sm" c="dimmed" ff="monospace">
                {maskedKey(k)}
              </Text>
            </Stack>
            <KeyStatusBadge status={k.status} />
          </Group>
          {k.status === 'rotating' && (
            <Alert color="yellow" variant="light" icon={<FiRefreshCw size={16} />}>
              {t.rotatedNotice(k.expiresAt ? formatDateTime(k.expiresAt) : t.graceEnds)}
            </Alert>
          )}
          {k.status === 'revoked' && (
            <Alert color="red" variant="light" icon={<FiSlash size={16} />}>
              {t.revokedNotice(k.revokedAt ? formatRelative(k.revokedAt) : '')}
            </Alert>
          )}
          <Group gap="xs" wrap="wrap">
            <Button
              size="xs"
              variant="light"
              leftSection={<FiEdit2 size={13} />}
              disabled={gone}
              onClick={() => h.onEdit(k)}
            >
              {t.edit}
            </Button>
            <Button
              size="xs"
              variant="light"
              color={k.enabled ? 'orange' : 'teal'}
              disabled={gone}
              loading={busy}
              onClick={() => h.onToggle(k)}
            >
              {k.enabled ? t.disable : t.enable}
            </Button>
            <Button
              size="xs"
              variant="light"
              leftSection={<FiRefreshCw size={13} />}
              disabled={gone}
              loading={busy}
              onClick={() => h.onRotate(k)}
            >
              {t.rotate}
            </Button>
            <Button
              size="xs"
              variant="light"
              color="red"
              leftSection={<FiSlash size={13} />}
              disabled={gone}
              loading={busy}
              onClick={() => h.onRevoke(k)}
            >
              {t.revoke}
            </Button>
            <Button
              size="xs"
              variant="subtle"
              color="red"
              leftSection={<FiTrash2 size={13} />}
              loading={busy}
              onClick={() => h.onDelete(k)}
            >
              {t.delete}
            </Button>
          </Group>
          <Tabs defaultValue="detail" keepMounted={false}>
            <Tabs.List>
              <Tabs.Tab value="detail" leftSection={<FiInfo size={14} />}>
                {t.tabDetail}
              </Tabs.Tab>
              <Tabs.Tab value="usage" leftSection={<FiActivity size={14} />}>
                {t.tabUsage}
              </Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="detail" pt="md">
              <Stack gap="lg">
                <Section title={t.access}>
                  <Field label={t.owner}>
                    <Group justify="flex-end">
                      <UserCell
                        row={{ userId: k.ownerId, userName: k.ownerName, userImage: k.ownerImage }}
                        subtitle={k.ownerEmail}
                      />
                    </Group>
                  </Field>
                  <Field label={t.ownerRole}>
                    <Badge size="sm" variant="light">
                      {k.ownerRole ?? 'member'}
                    </Badge>
                  </Field>
                  <Field label={t.scope}>
                    <Group justify="flex-end">
                      <ScopeChips scopes={k.scopes} max={20} />
                    </Group>
                  </Field>
                  <Field label={t.allowedIps}>
                    <Text size="sm" ff={k.allowedIps ? 'monospace' : undefined}>
                      {k.allowedIps ? k.allowedIps.split('\n').join(', ') : t.allIps}
                    </Text>
                  </Field>
                  <Field label={t.rateLimit}>
                    <Text size="sm">{rateLimitLabel(k, locale)}</Text>
                  </Field>
                </Section>
                <Divider />
                <Section title={t.validity}>
                  <Field label={t.statusField}>
                    <Text size="sm">{statusMeta(locale)[k.status].hint}</Text>
                  </Field>
                  <Field label={t.expiry}>
                    <Group justify="flex-end">
                      <ExpiryCell k={k} soonDays={soonDays} />
                    </Group>
                  </Field>
                  <Field label={t.created}>
                    <Text size="sm">{formatDateTime(k.createdAt)}</Text>
                  </Field>
                  <Field label={t.changed}>
                    <Text size="sm">{formatRelative(k.updatedAt)}</Text>
                  </Field>
                  {k.rotatedFromId && (
                    <Field label={t.rotatedFrom}>
                      <Copyable value={k.rotatedFromId} />
                    </Field>
                  )}
                </Section>
                <Divider />
                <Section title={t.lastActivity}>
                  <Field label={t.request}>
                    <Text size="sm">{k.lastRequest ? formatDateTime(k.lastRequest) : t.never}</Text>
                  </Field>
                  <Field label={t.fromIp}>
                    <Text size="sm" ff="monospace">
                      {k.lastIp ?? '—'}
                      {k.lastCountry ? ` ${countryFlag(k.lastCountry)}` : ''}
                    </Text>
                  </Field>
                  <Field label={t.keyId}>
                    <Copyable value={k.id} />
                  </Field>
                </Section>
                {k.note && (
                  <>
                    <Divider />
                    <Section title={t.note}>
                      <Text
                        size="sm"
                        style={{
                          // Mantine has no `whiteSpace` prop; the stored value keeps its own line breaks.
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {k.note}
                      </Text>
                    </Section>
                  </>
                )}
              </Stack>
            </Tabs.Panel>
            <Tabs.Panel value="usage" pt="md">
              <ApiKeyUsagePanel keyId={k.id} fetchUsage={fetchUsage} />
            </Tabs.Panel>
          </Tabs>
        </Stack>
      )}
    </Drawer>
  );
}
