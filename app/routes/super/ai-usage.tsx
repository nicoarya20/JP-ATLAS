import { Alert, Button, Skeleton, Stack, Text } from '@mantine/core';
import { requireRole } from '@server/guard';
import { ROLES } from '@server/permissions';
import { useQuery } from '@tanstack/react-query';
import { FiAlertCircle, FiRefreshCw } from 'react-icons/fi';
import { PolicySection } from '~/components/ai-usage/PolicySection';
import { PriceSection } from '~/components/ai-usage/PriceSection';
import { FeatureTable, ModelTable } from '~/components/ai-usage/UsageBreakdown';
import { UsageChart } from '~/components/ai-usage/UsageChart';
import { UsageErrors } from '~/components/ai-usage/UsageErrors';
import { UsageStats } from '~/components/ai-usage/UsageStats';
import { PageHeader } from '~/components/ui/PageHeader';
import { AI_USAGE_KEY, fetchUsage } from '~/lib/ai-usage-api';
import { describeApiError } from '~/lib/http';
import type { Route } from './+types/ai-usage';

export function meta() {
  return [{ title: 'Pemakaian AI — Simple PM' }];
}

// The report API is the only source (the aggregates live behind /api/ai-providers/usage), so the
// loader only guards and the page fetches on the client with skeletons.
export async function loader({ request }: Route.LoaderArgs) {
  await requireRole(request, ROLES.SUPER_ADMIN);
  return null;
}

export default function AiUsagePage() {
  const q = useQuery({ queryKey: AI_USAGE_KEY, queryFn: fetchUsage });
  return (
    <Stack gap="md" p={{ base: 'sm', md: 'md' }} maw={1100}>
      <PageHeader
        title="Pemakaian AI"
        description="Token, biaya, dan batas pemakaian AI per fitur"
        actions={
          <Button
            variant="default"
            leftSection={<FiRefreshCw size="1.25em" aria-hidden />}
            loading={q.isFetching}
            onClick={() => void q.refetch()}
          >
            Muat ulang
          </Button>
        }
      />
      {q.isPending && <Skeleton h={320} />}
      {q.isError && (
        <Alert
          color="danger"
          icon={<FiAlertCircle size="1.25em" aria-hidden />}
          title="Gagal memuat laporan"
        >
          <Text size="sm">{describeApiError(q.error)}</Text>
        </Alert>
      )}
      {q.data && (
        <>
          <UsageStats report={q.data} />
          <UsageChart daily={q.data.daily} />
          <FeatureTable rows={q.data.byFeature} />
          <ModelTable rows={q.data.byModel} />
        </>
      )}
      <UsageErrors />
      <PriceSection />
      <PolicySection />
    </Stack>
  );
}
