import { Alert, Button, Stack, Text } from '@mantine/core';
import { aiProvidersOverview } from '@server/ai/ai.overview';
import { requireRole } from '@server/guard';
import { ROLES } from '@server/permissions';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FiAlertCircle, FiRefreshCw } from 'react-icons/fi';
import { AiBackupTable } from '~/components/ai-providers/AiBackupTable';
import { AiFailoverPanel } from '~/components/ai-providers/AiFailoverPanel';
import { AiProviderForm } from '~/components/ai-providers/AiProviderForm';
import { AiProviderTable, EnvProviderCard } from '~/components/ai-providers/AiProviderTable';
import {
  backupAsRow,
  type FailoverOverview,
  useBackupActions,
} from '~/components/ai-providers/ai-slot.api';
import { PageHeader } from '~/components/ui/PageHeader';
import {
  AI_PROVIDERS_KEY,
  type AiProvidersOverview,
  fetchAiProviders,
  type ProviderRow,
  useAiProviderActions,
} from '~/lib/ai-providers-api';
import { toJson } from '~/lib/loader-json';
import type { Route } from './+types/ai';

export function meta() {
  return [{ title: 'AI Providers — Simple PM' }];
}

export async function loader({ request }: Route.LoaderArgs) {
  await requireRole(request, ROLES.SUPER_ADMIN);
  return {
    overview: toJson<AiProvidersOverview>(await aiProvidersOverview()),
    loadedAt: Date.now(),
  };
}

export default function AiProvidersPage({ loaderData }: Route.ComponentProps) {
  const [editing, setEditing] = useState<ProviderRow | null>(null);
  const [editingBackup, setEditingBackup] = useState<string | null>(null);
  const actions = useAiProviderActions();
  const backupActions = useBackupActions();
  const query = useQuery({
    queryKey: AI_PROVIDERS_KEY,
    queryFn: fetchAiProviders,
    initialData: loaderData.overview,
    initialDataUpdatedAt: loaderData.loadedAt,
  });
  const data = query.data as FailoverOverview;
  const backupRow = data.features.find((f) => f.feature === editingBackup);
  // Keep the open drawer pointing at the freshest row after a save or test refreshes the list.
  const openRow = editing
    ? (data.features.find((f) => f.feature === editing.feature) ?? null)
    : null;

  return (
    <Stack gap="md" p={{ base: 'sm', md: 'md' }} maw={1100}>
      <PageHeader
        title="AI Providers"
        description="Pilih penyedia, model, dan key untuk tiap fitur AI. Fitur tanpa pengaturan sendiri memakai Default, lalu env."
        actions={
          <Button
            variant="default"
            leftSection={<FiRefreshCw size="1.25em" aria-hidden />}
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Muat ulang
          </Button>
        }
      />
      {!data.masterKeyReady && (
        <Alert
          color="danger"
          icon={<FiAlertCircle size="1.25em" aria-hidden />}
          title="Kunci utama enkripsi belum diatur"
        >
          <Text size="sm">
            Isi{' '}
            <Text span ff="monospace">
              SIMPLE_PM_AI_MASTER_KEY
            </Text>{' '}
            (buat dengan{' '}
            <Text span ff="monospace">
              openssl rand -base64 32
            </Text>
            ) lalu restart server. Sebelum itu, semua slot di database (termasuk Ollama tanpa key)
            diabaikan, app memakai env SIMPLE_PM_AI*, dan key tidak bisa disimpan.
          </Text>
        </Alert>
      )}
      {query.isError && (
        <Alert color="danger" title="Gagal memuat">
          Daftar tidak bisa diperbarui. Coba muat ulang.
        </Alert>
      )}
      <AiProviderTable
        data={data}
        testing={actions.testingFeature}
        onEdit={setEditing}
        onTest={(row) => void actions.runTest(row.feature)}
        onDelete={actions.confirmRemove}
      />
      <AiBackupTable
        rows={data.features}
        testing={backupActions.testingFeature}
        onEdit={(r) => setEditingBackup(r.feature)}
        onTest={(r) => void backupActions.runTest(r.feature)}
        onDelete={(r) => backupActions.confirmRemove(r)}
      />
      <AiFailoverPanel />
      <EnvProviderCard env={data.env} />
      <AiProviderForm
        row={openRow}
        data={data}
        actions={actions}
        onClose={() => setEditing(null)}
      />
      <AiProviderForm
        row={backupRow ? backupAsRow(backupRow) : null}
        data={data}
        actions={backupActions}
        titlePrefix="Cadangan AI"
        onClose={() => setEditingBackup(null)}
      />
    </Stack>
  );
}
