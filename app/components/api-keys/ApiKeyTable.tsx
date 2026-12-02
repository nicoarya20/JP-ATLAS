import {
  ActionIcon,
  Box,
  Group,
  LoadingOverlay,
  Menu,
  Paper,
  Skeleton,
  Stack,
  Table,
  Text,
} from '@mantine/core';
import {
  FiEdit2,
  FiEye,
  FiMoreVertical,
  FiPause,
  FiPlay,
  FiRefreshCw,
  FiSlash,
  FiTrash2,
} from 'react-icons/fi';
import { useT } from '~/i18n';
import type { ApiKeyRow } from '~/lib/api-keys-api';
import { useTimeFormat } from '~/lib/time-format';
import { UserCell } from '../logs/LogCells';
import { ExpiryCell, KeyIdentityCell, KeyStatusBadge, ScopeChips, UsageCell } from './ApiKeyCells';

export type ApiKeyHandlers = {
  busyId: string | null;
  onOpen: (k: ApiKeyRow) => void;
  onEdit: (k: ApiKeyRow) => void;
  onToggle: (k: ApiKeyRow) => void;
  onRotate: (k: ApiKeyRow) => void;
  onRevoke: (k: ApiKeyRow) => void;
  onDelete: (k: ApiKeyRow) => void;
  onFilterOwner: (ownerId: string) => void;
};
type Props = ApiKeyHandlers & {
  rows: ApiKeyRow[];
  loading: boolean;
  fetching?: boolean;
  empty: React.ReactNode;
  soonDays: number;
};
const SKELETON_KEYS = ['s0', 's1', 's2', 's3', 's4', 's5'];

/** Kebab menu; no Tooltip around Menu.Target (it swallows the click). */
export function ApiKeyActionsMenu({ k, h }: { k: ApiKeyRow; h: ApiKeyHandlers }) {
  const t = useT('apiKeys').menu;
  const gone = k.status === 'revoked';
  const busy = h.busyId === k.id;
  return (
    <Menu position="bottom-end" withinPortal shadow="md" width={210}>
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" size="sm" loading={busy} aria-label={t.aria}>
          <FiMoreVertical size={15} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<FiEye size={14} />} onClick={() => h.onOpen(k)}>
          {t.detail}
        </Menu.Item>
        <Menu.Item leftSection={<FiEdit2 size={14} />} disabled={gone} onClick={() => h.onEdit(k)}>
          {t.edit}
        </Menu.Item>
        <Menu.Item
          leftSection={k.enabled ? <FiPause size={14} /> : <FiPlay size={14} />}
          disabled={gone}
          onClick={() => h.onToggle(k)}
        >
          {k.enabled ? t.disable : t.enable}
        </Menu.Item>
        <Menu.Item
          leftSection={<FiRefreshCw size={14} />}
          disabled={gone}
          onClick={() => h.onRotate(k)}
        >
          {t.rotate}
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item
          color="red"
          leftSection={<FiSlash size={14} />}
          disabled={gone}
          onClick={() => h.onRevoke(k)}
        >
          {t.revoke}
        </Menu.Item>
        <Menu.Item color="red" leftSection={<FiTrash2 size={14} />} onClick={() => h.onDelete(k)}>
          {t.delete}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

export function ApiKeyTable({ rows, loading, fetching = false, empty, soonDays, ...h }: Props) {
  const t = useT('apiKeys').table;
  return (
    <Box
      pos="relative"
      style={{
        // Mantine has no `overflowX` prop: the table scrolls sideways rather than widening the page
        // (CLAUDE.md mobile §2).
        overflowX: 'auto',
      }}
    >
      <LoadingOverlay visible={fetching && !loading} zIndex={5} overlayProps={{ blur: 1 }} />
      <Table highlightOnHover withTableBorder verticalSpacing="xs" fz="sm" miw={860}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t.key}</Table.Th>
            <Table.Th>{t.owner}</Table.Th>
            <Table.Th>{t.scope}</Table.Th>
            <Table.Th>{t.status}</Table.Th>
            <Table.Th visibleFrom="md">{t.expiry}</Table.Th>
            <Table.Th visibleFrom="lg">{t.usage}</Table.Th>
            <Table.Th w={48} />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {loading &&
            SKELETON_KEYS.map((k) => (
              <Table.Tr key={k}>
                <Table.Td colSpan={7}>
                  <Skeleton h={30} radius="sm" />
                </Table.Td>
              </Table.Tr>
            ))}
          {!loading &&
            rows.map((k) => (
              <Table.Tr
                key={k.id}
                onClick={() => h.onOpen(k)}
                style={{
                  // Mantine has no `cursor` prop; clicking here opens the detail view.
                  cursor: 'pointer',
                }}
              >
                <Table.Td>
                  <KeyIdentityCell k={k} />
                </Table.Td>
                <Table.Td>
                  <Box
                    onClick={(e) => {
                      e.stopPropagation();
                      h.onFilterOwner(k.ownerId);
                    }}
                  >
                    <UserCell
                      row={{ userId: k.ownerId, userName: k.ownerName, userImage: k.ownerImage }}
                      subtitle={k.ownerEmail}
                    />
                  </Box>
                </Table.Td>
                <Table.Td>
                  <ScopeChips scopes={k.scopes} />
                </Table.Td>
                <Table.Td>
                  <KeyStatusBadge status={k.status} size="xs" />
                </Table.Td>
                <Table.Td visibleFrom="md">
                  <ExpiryCell k={k} soonDays={soonDays} />
                </Table.Td>
                <Table.Td visibleFrom="lg">
                  <UsageCell k={k} />
                </Table.Td>
                <Table.Td onClick={(e) => e.stopPropagation()}>
                  <ApiKeyActionsMenu k={k} h={h} />
                </Table.Td>
              </Table.Tr>
            ))}
          {!loading && rows.length === 0 && (
            <Table.Tr>
              <Table.Td colSpan={7}>{empty}</Table.Td>
            </Table.Tr>
          )}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

export function ApiKeyCardList({ rows, loading, empty, soonDays, ...h }: Props) {
  const { relative: formatRelative } = useTimeFormat();
  const t = useT('apiKeys').cells;
  if (loading) {
    return (
      <Stack gap="xs">
        {SKELETON_KEYS.slice(0, 4).map((k) => (
          <Skeleton key={k} h={110} radius="md" />
        ))}
      </Stack>
    );
  }
  if (rows.length === 0) return <Paper withBorder>{empty}</Paper>;
  return (
    <Stack gap="xs">
      {rows.map((k) => (
        <Paper
          key={k.id}
          withBorder
          p="sm"
          onClick={() => h.onOpen(k)}
          style={{
            // Mantine has no `cursor` prop; clicking here opens the detail view.
            cursor: 'pointer',
          }}
        >
          <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
            <Stack gap="xs" miw={0} flex={1}>
              <Group gap="xs" wrap="nowrap" justify="space-between">
                <KeyIdentityCell k={k} />
                <KeyStatusBadge status={k.status} size="xs" />
              </Group>
              <UserCell
                row={{ userId: k.ownerId, userName: k.ownerName, userImage: k.ownerImage }}
                subtitle={k.ownerEmail}
                compact
              />
              <ScopeChips scopes={k.scopes} max={4} />
              <Text size="xs" c="dimmed">
                {k.expiresAt ? t.cardExpiry(formatRelative(k.expiresAt)) : t.cardNoExpiry} ·{' '}
                {t.cardUsage(k.usage24h)}
              </Text>
            </Stack>
            <Box onClick={(e) => e.stopPropagation()} flex="0 0 auto">
              <ApiKeyActionsMenu k={k} h={h} />
            </Box>
          </Group>
        </Paper>
      ))}
    </Stack>
  );
}
