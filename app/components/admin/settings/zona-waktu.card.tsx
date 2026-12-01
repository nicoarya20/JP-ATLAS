/**
 * Pengaturan › Identitas › Zona waktu tim (QC-09, ADR 0006). One zone for the whole team decides
 * which day is "hari ini", when reminders fire and when the briefing turns over. Reads and writes
 * `GET/PUT /api/settings/team-time-zone` (Admin + super-admin). After a save the route loaders are
 * revalidated so the root loader hands the browser the new zone too.
 */
import { Button, Group, Radio, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  isTeamTimeZone,
  TEAM_TIME_ZONE_LABELS,
  TEAM_TIME_ZONES,
  type TeamTimeZone,
} from '@server/metrics/team-zone';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FiRefreshCw } from 'react-icons/fi';
import { useRevalidator } from 'react-router';
import { OverrideBadge, SettingsCard } from '~/components/settings/SettingsParts';
import { EmptyState } from '~/components/ui/EmptyState';
import { client } from '~/lib/eden';
import { unwrap } from '~/lib/projects-api';

export type TeamTimeZoneData = {
  stored: TeamTimeZone | null;
  fallback: string;
  effective: string;
};

const QUERY_KEY = ['team-time-zone'] as const;

/** Where each zone applies, so an Admin outside Java recognises theirs. */
const REGION: Record<TeamTimeZone, string> = {
  'Asia/Jakarta': 'Sumatra, Jawa, Kalimantan Barat dan Tengah',
  'Asia/Makassar': 'Bali, Nusa Tenggara, Sulawesi, Kalimantan Selatan, Timur dan Utara',
  'Asia/Jayapura': 'Maluku dan Papua',
};

const fetchTeamTimeZone = async () =>
  unwrap(await client.api.settings['team-time-zone'].get()) as TeamTimeZoneData;
const saveTeamTimeZone = async (zone: TeamTimeZone | null) =>
  unwrap(await client.api.settings['team-time-zone'].put({ zone })) as TeamTimeZoneData;

/** "WITA (Asia/Makassar)" for a known zone; the raw IANA name for an env-only one. */
export function zoneName(zone: string): string {
  const label = TEAM_TIME_ZONE_LABELS[zone as TeamTimeZone];
  return label ? `${label} (${zone})` : zone;
}

export function ZonaWaktuCard() {
  const qc = useQueryClient();
  const revalidator = useRevalidator();
  const q = useQuery({ queryKey: QUERY_KEY, queryFn: fetchTeamTimeZone });
  // Null = no unsaved pick, so the stored zone shows from the first (server) render on.
  const [draft, setDraft] = useState<TeamTimeZone | null>(null);

  const save = useMutation({
    mutationFn: saveTeamTimeZone,
    onSuccess: (saved) => {
      qc.setQueryData(QUERY_KEY, saved);
      setDraft(null);
      revalidator.revalidate();
      notifications.show({
        color: 'teal',
        message: `Zona waktu tim kini ${zoneName(saved.effective)}.`,
      });
    },
    onError: (e: Error) =>
      notifications.show({ color: 'red', title: 'Gagal menyimpan zona waktu', message: e.message }),
  });

  if (q.isPending)
    return (
      <Text size="sm" c="dimmed" ta="center" py="xl">
        Memuat zona waktu tim…
      </Text>
    );
  if (q.isError)
    return (
      <EmptyState
        icon={FiRefreshCw}
        title="Gagal memuat zona waktu tim"
        description="Pengaturan tidak bisa dibaca dari server. Coba lagi."
        action={{ label: 'Coba lagi', onClick: () => void q.refetch() }}
      />
    );

  const { stored, fallback, effective } = q.data;
  const choice = draft ?? effective;
  const dirty = draft !== null && draft !== effective;
  const resetting = save.isPending && save.variables === null;

  return (
    <SettingsCard
      title="Zona waktu tim"
      description="Satu zona untuk semua orang: menentukan tanggal “hari ini”, jam pengingat acara, dan pergantian briefing harian. Jam yang diketik di formulir dibaca dalam zona ini."
    >
      <Radio.Group
        label={
          <Group component="span" gap="xs">
            Zona yang dipakai
            <OverrideBadge overridden={stored !== null} />
          </Group>
        }
        description={`Bawaan: ${zoneName(fallback)}.`}
        value={choice}
        onChange={(v) => setDraft(isTeamTimeZone(v) ? v : null)}
      >
        <Stack gap="xs" mt="xs">
          {TEAM_TIME_ZONES.map((zone) => (
            <Radio key={zone} value={zone} label={zoneName(zone)} description={REGION[zone]} />
          ))}
        </Stack>
      </Radio.Group>

      <Group justify="space-between" gap="xs" wrap="wrap">
        <Button
          variant="subtle"
          color="gray"
          onClick={() => save.mutate(null)}
          loading={resetting}
          disabled={stored === null || save.isPending}
        >
          Kembalikan ke bawaan
        </Button>
        <Button
          onClick={() => draft && save.mutate(draft)}
          loading={save.isPending && !resetting}
          disabled={!dirty || save.isPending}
        >
          Simpan zona waktu
        </Button>
      </Group>
    </SettingsCard>
  );
}
