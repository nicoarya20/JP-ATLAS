import { Badge, Stack, Text } from '@mantine/core';
import { useTimeFormat } from '~/lib/time-format';
import type { BreakerView } from './ai-slot.api';

const HARD_LABEL: Record<string, string> = {
  auth: 'key ditolak',
  not_found: 'model/alamat tidak ditemukan',
  unsupported: 'tidak didukung',
  http_client: 'permintaan ditolak',
};

/** Breaker state of one slot in words and colour: Normal, Terbuka sampai ..., Uji coba, or Rusak with the reason. */
export function AiBreakerBadge({ view }: { view: BreakerView | null | undefined }) {
  const { dateTime } = useTimeFormat();
  if (!view) return null;
  if (view.hard) {
    return (
      <Stack gap={2} align="flex-start">
        <Badge variant="light" color="danger">
          Rusak: {HARD_LABEL[view.hard] ?? view.hard}
        </Badge>
        <Text size="xs" c="dimmed">
          Simpan ulang atau uji koneksi yang berhasil untuk memulihkan.
        </Text>
      </Stack>
    );
  }
  if (view.state === 'open') {
    return (
      <Badge variant="light" color="danger">
        {view.openUntil ? `Terbuka sampai ${dateTime(view.openUntil)}` : 'Terbuka'}
      </Badge>
    );
  }
  if (view.state === 'half_open') {
    return (
      <Badge variant="light" color="warn">
        Uji coba
      </Badge>
    );
  }
  return (
    <Badge variant="light" color="ok">
      Normal
    </Badge>
  );
}
