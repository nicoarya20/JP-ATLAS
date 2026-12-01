// STUB(F0): placeholder page; B2 builds the usage report in Wave 1 — docs/plans/ai-phase-bcd.md
import { Stack } from '@mantine/core';
import { requireRole } from '@server/guard';
import { ROLES } from '@server/permissions';
import { FiBarChart2 } from 'react-icons/fi';
import { EmptyState } from '~/components/ui/EmptyState';
import { PageHeader } from '~/components/ui/PageHeader';
import type { Route } from './+types/ai-usage';

export function meta() {
  return [{ title: 'Pemakaian AI — Simple PM' }];
}

export async function loader({ request }: Route.LoaderArgs) {
  await requireRole(request, ROLES.SUPER_ADMIN);
  return null;
}

export default function AiUsagePage() {
  return (
    <Stack gap="md" p={{ base: 'sm', md: 'md' }} maw={960}>
      <PageHeader
        title="Pemakaian AI"
        description="Token, biaya, dan batas pemakaian AI per fitur"
      />
      <EmptyState
        icon={FiBarChart2}
        title="Laporan pemakaian belum tersedia"
        description="Pemakaian AI mulai tercatat setelah fitur ini selesai dibangun."
      />
    </Stack>
  );
}
