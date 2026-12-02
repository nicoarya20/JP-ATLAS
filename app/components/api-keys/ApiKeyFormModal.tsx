import {
  Alert,
  Button,
  Divider,
  Group,
  Modal,
  NumberInput,
  Select,
  Stack,
  Switch,
  TagsInput,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FiAlertCircle } from 'react-icons/fi';
import { useT } from '~/i18n';
import { DEFAULT_USER_FILTERS, fetchUsers } from '~/lib/admin-users-api';
import type { ApiKeyInput, ApiKeyPatch, KeyClient, ScopeDef } from '~/lib/api-keys-api';
import {
  DEFAULT_EXPIRY,
  DEFAULT_WINDOW,
  type Draft,
  draftFromRow,
  EMPTY_DRAFT,
  EXPIRY_VALUES,
  WINDOW_VALUES,
} from './api-key-form.model';
import { ScopePicker } from './ScopePicker';
import type { FormState, Reveal } from './useApiKeyActions';

type Props = {
  state: FormState | null;
  scopes: ScopeDef[];
  client: KeyClient;
  /** Personal mode: the caller is the owner, so there is no owner picker. */
  self?: { ownerRole: string | null };
  onClose: () => void;
  onCreated: (r: Reveal) => void;
  onSaved: () => Promise<unknown>;
};

/** Create (reveal once afterwards) or edit an API key. Owner is fixed after creation. */
export function ApiKeyFormModal({
  state,
  scopes,
  client,
  self,
  onClose,
  onCreated,
  onSaved,
}: Props) {
  const t = useT('apiKeys').form;
  const [d, setD] = useState<Draft>(EMPTY_DRAFT);
  const [ownerSearch, setOwnerSearch] = useState('');
  const [debounced] = useDebouncedValue(ownerSearch, 250);
  const edit = state?.mode === 'edit' ? state.row : null;
  const isSelf = Boolean(self);
  const selfRole = self?.ownerRole ?? null;
  useEffect(() => {
    if (!state) return;
    if (state.mode === 'edit') setD(draftFromRow(state.row));
    else
      setD({
        ...EMPTY_DRAFT,
        ownerId: isSelf ? 'me' : null,
        ownerRole: selfRole,
        name: state.preset?.name ?? '',
        scopes: state.preset?.scopes ?? [],
      });
    setOwnerSearch('');
  }, [state, isSelf, selfRole]);
  const owners = useQuery({
    queryKey: ['api-key-owner-search', debounced],
    queryFn: () => fetchUsers({ ...DEFAULT_USER_FILTERS, search: debounced, page: 1, limit: 10 }),
    enabled: state?.mode === 'create' && !self,
    staleTime: 30_000,
  });
  const ownerOptions = (owners.data?.users ?? []).map((u) => ({
    value: u.id,
    label: `${u.name} · ${u.email} (${u.role ?? 'member'})`,
  }));
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const isSuper = d.ownerRole === 'super-admin';
  const expiryOptions = [
    ...(edit ? [{ value: 'keep', label: t.expiryKeep }] : []),
    ...EXPIRY_VALUES.map((value) => ({
      value: value as string,
      label: t.expiryOptions[value],
      disabled: value === 'never' && !isSuper,
    })),
  ];
  const expiresDays = d.expiry === 'never' ? null : Number(d.expiry);
  const common = {
    name: d.name.trim(),
    scopes: d.scopes,
    rateLimitMax: d.rateLimited ? d.rateMax : null,
    rateLimitWindowMs: d.rateLimited ? Number(d.window) : null,
    allowedIps: d.ips.length ? d.ips : null,
    note: d.note.trim() || null,
  };
  const fail = (e: Error) =>
    notifications.show({ color: 'red', title: t.saveFailed, message: e.message });
  const create = useMutation({
    mutationFn: (input: ApiKeyInput) => client.create(input),
    onSuccess: async (r) => {
      await onSaved();
      onClose();
      onCreated({ key: r.key, row: r.row });
    },
    onError: fail,
  });
  const save = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ApiKeyPatch }) => client.update(id, patch),
    onSuccess: async () => {
      await onSaved();
      onClose();
      notifications.show({ color: 'teal', message: t.saved });
    },
    onError: fail,
  });
  const valid = d.name.trim().length >= 2 && d.scopes.length > 0 && (edit || d.ownerId);
  const submit = () => {
    if (!valid) return;
    if (edit) {
      const patch: ApiKeyPatch = { ...common };
      if (d.expiry !== 'keep') patch.expiresDays = expiresDays;
      return save.mutate({ id: edit.id, patch });
    }
    create.mutate({ ...common, ownerId: d.ownerId as string, expiresDays });
  };
  const pending = create.isPending || save.isPending;

  return (
    <Modal
      opened={state !== null}
      onClose={onClose}
      title={edit ? t.editTitle(edit.name ?? '') : t.createTitle}
      size="lg"
      padding="md"
    >
      <Stack gap="md">
        <TextInput
          label={t.name}
          placeholder={t.namePlaceholder}
          description={t.nameHint}
          value={d.name}
          onChange={(e) => set({ name: e.currentTarget.value })}
          maxLength={60}
          required
          data-autofocus
        />
        {edit ? (
          <Text size="sm" c="dimmed">
            {t.ownerFixed(edit.ownerEmail ?? edit.ownerId, edit.ownerRole ?? 'member')}
          </Text>
        ) : self ? (
          <Text size="sm" c="dimmed">
            {t.ownerSelf(self.ownerRole ?? 'member')}
          </Text>
        ) : (
          <Select
            label={t.owner}
            description={t.ownerHint}
            placeholder={t.ownerPlaceholder}
            searchable
            clearable
            nothingFoundMessage={owners.isFetching ? t.searching : t.userNotFound}
            searchValue={ownerSearch}
            onSearchChange={setOwnerSearch}
            data={ownerOptions}
            value={d.ownerId}
            onChange={(v) => {
              const u = owners.data?.users.find((x) => x.id === v);
              set({
                ownerId: v,
                ownerRole: u?.role ?? null,
                scopes: [],
                expiry: DEFAULT_EXPIRY,
              });
            }}
            required
          />
        )}
        <Divider />
        <ScopePicker
          scopes={scopes}
          value={d.scopes}
          onChange={(scopes) => set({ scopes })}
          ownerRole={d.ownerRole}
        />
        <Divider />
        <Select
          label={t.expiry}
          description={edit ? t.expiryEditHint : t.expiryCreateHint}
          data={expiryOptions}
          value={d.expiry}
          onChange={(v) => set({ expiry: v ?? DEFAULT_EXPIRY })}
          allowDeselect={false}
        />
        <Stack gap="xs">
          <Switch
            label={t.rateSwitch}
            description={t.rateSwitchHint}
            checked={d.rateLimited}
            onChange={(e) => set({ rateLimited: e.currentTarget.checked })}
          />
          {d.rateLimited && (
            <Group gap="xs" wrap="wrap">
              <NumberInput
                w={{ base: '100%', sm: 160 }}
                min={1}
                max={1_000_000}
                allowDecimal={false}
                value={d.rateMax}
                onChange={(v) => set({ rateMax: Number(v) || 1 })}
                inputMode="numeric"
                aria-label={t.rateMaxAria}
                suffix={t.rateSuffix}
              />
              <Select
                w={{ base: '100%', sm: 160 }}
                data={WINDOW_VALUES.map((value) => ({
                  value: value as string,
                  label: t.windows[value],
                }))}
                value={d.window}
                onChange={(v) => set({ window: v ?? DEFAULT_WINDOW })}
                allowDeselect={false}
                aria-label={t.rateWindowAria}
              />
            </Group>
          )}
        </Stack>
        <TagsInput
          label={t.ips}
          description={t.ipsHint}
          placeholder={t.ipsPlaceholder}
          value={d.ips}
          onChange={(ips) => set({ ips })}
          maxTags={50}
          splitChars={[',', ' ']}
        />
        <Textarea
          label={t.note}
          placeholder={t.notePlaceholder}
          value={d.note}
          onChange={(e) => set({ note: e.currentTarget.value })}
          maxLength={500}
          autosize
          minRows={2}
        />
        {!edit && (
          <Alert color="blue" icon={<FiAlertCircle size={16} />} variant="light">
            {t.onceNotice}
          </Alert>
        )}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose} disabled={pending}>
            {t.cancel}
          </Button>
          <Button onClick={submit} loading={pending} disabled={!valid}>
            {edit ? t.save : t.create}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
