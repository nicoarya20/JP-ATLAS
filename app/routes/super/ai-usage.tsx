import { Alert, Button, Skeleton, Stack, Text } from '@mantine/core';
import { getAiPolicy } from '@server/ai/ai.policy.repo';
import { LIMITABLE_FEATURES, POLICY_ROLES } from '@server/ai/ai.policy.validate';
import { DEFAULT_RANGE_DAYS, usageReport } from '@server/ai/ai.usage.report';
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
import {
  AI_USAGE_KEY,
  fetchUsage,
  type PolicyResponse,
  type UsageReport,
} from '~/lib/ai-usage-api';
import { describeApiError } from '~/lib/http';
import { toJson } from '~/lib/loader-json';
import type { Route } from './+types/ai-usage';

export function meta() {
  return [{ title: 'Pemakaian AI — Simple PM' }];
}

export async function loader({ request }: Route.LoaderArgs) {
  await requireRole(request, ROLES.SUPER_ADMIN);
  const [report, policy] = await Promise.all([usageReport(DEFAULT_RANGE_DAYS), getAiPolicy()]);
  return {
    report: toJson<UsageReport>(report),
    policy: toJson<PolicyResponse>({ policy, features: LIMITABLE_FEATURES, roles: POLICY_ROLES }),
    loadedAt: Date.now(),
  };
}

export default function AiUsagePage({ loaderData }: Route.ComponentProps) {
  const q = useQuery({
    queryKey: AI_USAGE_KEY,
    queryFn: fetchUsage,
    initialData: loaderData.report,
    initialDataUpdatedAt: loaderData.loadedAt,
  });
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
      <PolicySection initial={loaderData.policy} loadedAt={loaderData.loadedAt} />
    </Stack>
  );
}
