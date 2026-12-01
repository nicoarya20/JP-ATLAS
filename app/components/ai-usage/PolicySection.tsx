import {
  Alert,
  Button,
  Divider,
  Group,
  NumberInput,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Textarea,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FiAlertCircle } from 'react-icons/fi';
import { SectionCard } from '~/components/ui/SectionCard';
import {
  AI_POLICY_KEY,
  fetchPolicy,
  type PolicyResponse,
  usePolicyActions,
} from '~/lib/ai-usage-api';
import {
  formToPolicyPatch,
  type PolicyFormState,
  policyToForm,
  RETENTION_MAX_DAYS,
  RETENTION_MIN_DAYS,
  TONE_MAX_CHARS,
  validatePolicyForm,
} from '~/lib/ai-usage-format';
import { describeApiError } from '~/lib/http';

type Dict = 'featureDailyCalls' | 'assistantDailyMessages';

/** "Batas" card: per-feature daily calls, global token cap, assistant limits, retention and tone. */
export function PolicySection({
  initial,
  loadedAt,
}: {
  initial: PolicyResponse;
  loadedAt: number;
}) {
  const q = useQuery({
    queryKey: AI_POLICY_KEY,
    queryFn: fetchPolicy,
    initialData: initial,
    initialDataUpdatedAt: loadedAt,
  });
  const save = usePolicyActions();
  const [form, setForm] = useState<PolicyFormState | null>(null);
  const data: PolicyResponse | undefined = q.data;
  useEffect(() => {
    if (data) setForm(policyToForm(data.policy, data.features, data.roles));
  }, [data]);

  if (q.isPending || (data && !form)) return <Skeleton h={240} />;
  if (q.isError || !data || !form) {
    return (
      <Alert
        color="danger"
        icon={<FiAlertCircle size="1.25em" aria-hidden />}
        title="Gagal memuat batas"
      >
        <Stack gap="xs" align="flex-start">
          <Text size="sm">{describeApiError(q.error)}</Text>
          <Button
            size="xs"
            variant="default"
            loading={q.isFetching}
            onClick={() => void q.refetch()}
          >
            Coba lagi
          </Button>
        </Stack>
      </Alert>
    );
  }
  const error = validatePolicyForm(form);
  const setDict = (d: Dict, key: string, v: string) =>
    setForm({ ...form, [d]: { ...form[d], [key]: v } });
  const field = (d: Dict, key: string, label: string) => (
    <NumberInput
      key={`${d}-${key}`}
      label={label}
      placeholder="Tanpa batas"
      min={0}
      allowDecimal={false}
      allowNegative={false}
      thousandSeparator="."
      decimalSeparator=","
      value={form[d][key] === '' ? '' : Number(form[d][key])}
      onChange={(v) => setDict(d, key, String(v))}
      inputMode="numeric"
    />
  );

  return (
    <SectionCard title="Batas" subtitle="Kosongkan kolom batas untuk mematikan batas itu">
      <Stack gap="md">
        <Text fw={600} size="sm">
          Panggilan per pengguna per hari, per fitur
        </Text>
        <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
          {data.features.map((f) => field('featureDailyCalls', f, f))}
        </SimpleGrid>
        <NumberInput
          label="Batas token harian (semua fitur)"
          placeholder="Tanpa batas"
          min={0}
          allowDecimal={false}
          allowNegative={false}
          thousandSeparator="."
          decimalSeparator=","
          value={form.globalDailyTokenCap === '' ? '' : Number(form.globalDailyTokenCap)}
          onChange={(v) => setForm({ ...form, globalDailyTokenCap: String(v) })}
          inputMode="numeric"
        />
        <Divider />
        <Text fw={600} size="sm">
          Asisten: pesan per hari menurut peran
        </Text>
        <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="sm">
          {data.roles.map((r) => field('assistantDailyMessages', r, r))}
        </SimpleGrid>
        <NumberInput
          label="Simpan percakapan asisten (hari)"
          min={RETENTION_MIN_DAYS}
          max={RETENTION_MAX_DAYS}
          allowDecimal={false}
          value={form.assistantRetentionDays === '' ? '' : Number(form.assistantRetentionDays)}
          onChange={(v) => setForm({ ...form, assistantRetentionDays: String(v) })}
          inputMode="numeric"
          maw={240}
        />
        <Textarea
          label="Gaya bahasa asisten"
          description="Opsional. Ditambahkan ke instruksi asisten."
          maxLength={TONE_MAX_CHARS}
          autosize
          minRows={3}
          value={form.assistantTone}
          onChange={(e) => setForm({ ...form, assistantTone: e.currentTarget.value })}
        />
        <Group justify="space-between" wrap="wrap">
          <Text size="xs" c="danger">
            {error ?? ''}
          </Text>
          <Button
            loading={save.loading}
            disabled={error !== null}
            onClick={() => void save.run(formToPolicyPatch(form))}
          >
            Simpan batas
          </Button>
        </Group>
      </Stack>
    </SectionCard>
  );
}
