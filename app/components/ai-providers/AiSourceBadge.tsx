import { Badge, Stack, Text } from '@mantine/core';
import type { ProviderRow } from '~/lib/ai-providers-api';

const SOURCE: Record<ProviderRow['active'], { label: string; color: string }> = {
  db: { label: 'Database', color: 'atlas' },
  default: { label: 'Ikut Default', color: 'ok' },
  env: { label: 'Env (cadangan)', color: 'warn' },
  none: { label: 'Tidak aktif', color: 'gray' },
};

const PROBLEM: Record<NonNullable<ProviderRow['problem']>, string> = {
  decrypt_failed: 'Kunci tidak bisa dibuka',
  disabled: 'Slot dimatikan',
  no_key: 'Key belum diisi',
};

/** Where a feature gets its AI settings from, in words and colour, plus the problem that bypassed its own slot. */
export function AiSourceBadge({ row }: { row: ProviderRow }) {
  const { label, color } = SOURCE[row.active];
  return (
    <Stack gap={2} align="flex-start">
      <Badge variant="light" color={color}>
        {label}
      </Badge>
      {row.problem && (
        <Text size="xs" c="danger">
          {PROBLEM[row.problem]}
        </Text>
      )}
    </Stack>
  );
}
