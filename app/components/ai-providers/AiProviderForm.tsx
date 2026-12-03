import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Group,
  NumberInput,
  PasswordInput,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core';
import { endpointUrl } from '@server/ai/ai.endpoint';
import { AI_ADAPTERS, type AiAdapter, type AiFeature, type AiPreset } from '@server/ai/ai.features';
import { useState } from 'react';
import { FiAlertTriangle, FiInfo } from 'react-icons/fi';
import { useT } from '~/i18n';
import type {
  AiProvidersOverview,
  ProviderRow,
  SlotForm,
  useAiProviderActions,
} from '~/lib/ai-providers-api';
import {
  ADAPTER_LABEL,
  AUDIO_PRESET_HINT,
  AUDIO_TIMEOUT_MAX_MS,
  AUTH_HEADER_OPTIONS,
  CHAT_TIMEOUT_MAX_MS,
  defaultPresetFor,
  PRESET_DEFAULTS,
  PRESET_HINT,
  presetDefaultsFor,
  presetsFor,
} from '~/lib/ai-providers-presets';
import { AiCompatSwitch } from './AiCompatSwitch';
import { AiSpeakerSamplePanel } from './AiSpeakerSamplePanel';

type Actions = ReturnType<typeof useAiProviderActions>;
type Props = {
  row: ProviderRow | null;
  data: AiProvidersOverview;
  actions: Actions;
  /** Drawer title prefix; the backup slot passes "Cadangan AI". */
  titlePrefix?: string;
  /** Shows the recording test of the speaker-separation slot (primary slot only). */
  withSample?: boolean;
  onClose: () => void;
};

/** Same scheme, host and port; the server is authoritative, this only drives the hint. */
function sameOrigin(a: string, b: string): boolean {
  try {
    return new URL(a.trim()).origin === new URL(b.trim()).origin;
  } catch {
    return false;
  }
}

const MASTER_KEY_HELP = 'openssl rand -base64 32';
const presetOptionsFor = (feature: AiFeature) =>
  presetsFor(feature).map((p) => ({ value: p, label: PRESET_DEFAULTS[p].label }));
const adapterOptions = AI_ADAPTERS.map((a) => ({ value: a, label: ADAPTER_LABEL[a] }));

function initialForm(row: ProviderRow): SlotForm {
  const slot = row.slot;
  if (slot) {
    return {
      preset: slot.preset,
      adapter: slot.adapter,
      baseUrl: slot.baseUrl,
      model: slot.model,
      authHeader: slot.authHeader,
      systemInUser: slot.systemInUser,
      timeoutMs: slot.timeoutMs,
      maxTokens: slot.maxTokens,
      enabled: slot.enabled,
    };
  }
  const preset = defaultPresetFor(row.feature);
  const { adapter, baseUrl, model } = presetDefaultsFor(preset, row.feature);
  return { preset, adapter, baseUrl, model, enabled: true };
}

function FormBody({
  row,
  data,
  actions,
  withSample,
  onClose,
}: Omit<Props, 'row'> & { row: ProviderRow }) {
  const t = useT('aiSpeakers');
  const [form, setForm] = useState<SlotForm>(() => initialForm(row));
  const patch = (p: Partial<SlotForm>) => setForm((f) => ({ ...f, ...p }));
  const slot = row.slot;
  const audio = row.feature === 'meeting_audio';
  const speakers = row.feature === 'meeting_speakers';
  const speech = audio || speakers;
  const locked = !data.masterKeyReady;
  const incomplete = !form.baseUrl.trim() || !form.model.trim();
  const pickPreset = (value: string | null) => {
    if (!value) return;
    const d = presetDefaultsFor(value as AiPreset, row.feature);
    patch({ preset: value as AiPreset, adapter: d.adapter, baseUrl: d.baseUrl, model: d.model });
  };
  const payload = (): SlotForm => ({
    ...form,
    apiKey: form.apiKey?.trim() || undefined,
    baseUrl: form.baseUrl.trim(),
    model: form.model.trim(),
  });
  const onSave = async () => {
    const res = await actions.save.run({ feature: row.feature, form: payload() });
    if (res.ok) onClose();
  };
  const originChanged = Boolean(slot) && !sameOrigin(slot?.baseUrl ?? '', form.baseUrl);
  const keyHint =
    slot?.hasKey && originChanged
      ? 'Base URL berubah — masukkan key baru untuk alamat ini'
      : slot?.hasKey
        ? `Tersimpan (••••${slot.keyLast4}) — kosongkan untuk mempertahankan`
        : presetDefaultsFor(form.preset, row.feature).keyOptional
          ? 'Opsional untuk model lokal'
          : 'Tempel key dari penyedia';

  return (
    <Stack gap="md">
      {locked && (
        <Alert
          color="danger"
          icon={<FiAlertTriangle size="1.25em" aria-hidden />}
          title="Kunci utama enkripsi belum diatur"
        >
          <Text size="sm">
            Key tidak bisa disimpan sebelum{' '}
            <Text span ff="monospace">
              SIMPLE_PM_AI_MASTER_KEY
            </Text>{' '}
            diisi dengan 32 byte base64 (buat dengan{' '}
            <Text span ff="monospace">
              {MASTER_KEY_HELP}
            </Text>
            ), lalu restart server. Form dikunci sampai itu selesai.
          </Text>
        </Alert>
      )}
      {!data.allowPrivateUrls && (
        <Alert color="atlas" variant="light" icon={<FiInfo size="1.25em" aria-hidden />}>
          <Text size="sm">
            Ollama di localhost atau jaringan lokal butuh{' '}
            <Text span ff="monospace">
              SIMPLE_PM_AI_ALLOW_PRIVATE_URL=true
            </Text>{' '}
            di env server.
          </Text>
        </Alert>
      )}
      {audio && (
        <Alert color="atlas" variant="light" icon={<FiInfo size="1.25em" aria-hidden />}>
          <Text size="sm">
            Suara rapat mengubah rekaman rapat jadi teks. Model chat tidak bisa dipakai di sini.
            {row.active === 'env'
              ? ' Slot ini kosong, jadi Groq dari GROQ_API_KEY di .env sedang dipakai.'
              : ' Bila slot kosong dan GROQ_API_KEY ada di .env, Groq dipakai.'}
          </Text>
        </Alert>
      )}
      {speakers && (
        <Alert color="atlas" variant="light" icon={<FiInfo size="1.25em" aria-hidden />}>
          <Text size="sm">{t.about}</Text>
        </Alert>
      )}
      <Select
        label="Penyedia"
        description={audio ? AUDIO_PRESET_HINT[form.preset] : PRESET_HINT[form.preset]}
        data={presetOptionsFor(row.feature)}
        value={form.preset}
        onChange={pickPreset}
        allowDeselect={false}
        disabled={locked}
      />
      <Select
        label="Adapter"
        description={
          audio
            ? 'Tetap OpenAI Transcriptions untuk Suara rapat.'
            : speakers
              ? t.adapterHint
              : 'Protokol yang dipakai penyedia ini.'
        }
        data={adapterOptions}
        value={form.adapter}
        onChange={(v) => v && patch({ adapter: v as AiAdapter })}
        allowDeselect={false}
        disabled={locked || speech}
      />
      {!speakers && (
        <Select
          label="Header otentikasi"
          description="Tempat key dikirim. Otomatis cocok untuk penyedia resmi; gateway kantor kadang beda."
          data={AUTH_HEADER_OPTIONS.map((o) => ({ ...o }))}
          value={form.authHeader ?? 'auto'}
          onChange={(v) =>
            patch({ authHeader: !v || v === 'auto' ? null : (v as 'x-api-key' | 'bearer') })
          }
          allowDeselect={false}
          disabled={locked}
        />
      )}
      <Stack gap={4}>
        <TextInput
          label="Alamat dasar (Base URL)"
          inputMode="url"
          value={form.baseUrl}
          onChange={(e) => patch({ baseUrl: e.currentTarget.value })}
          disabled={locked}
          required
        />
        {form.baseUrl.trim() && (
          <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
            Alamat yang dipanggil: {endpointUrl(form.adapter, form.baseUrl)}
          </Text>
        )}
      </Stack>
      <TextInput
        label="Model"
        description="Isi bebas; preset hanya mengisi awal."
        value={form.model}
        onChange={(e) => patch({ model: e.currentTarget.value })}
        disabled={locked}
        required
      />
      <PasswordInput
        label="Key API"
        placeholder={keyHint}
        description={
          slot?.hasKey && originChanged
            ? 'Key tersimpan tidak dikirim ke alamat baru. Isi key baru, atau simpan tanpa key hanya untuk model lokal.'
            : undefined
        }
        autoComplete="off"
        value={form.apiKey ?? ''}
        onChange={(e) => patch({ apiKey: e.currentTarget.value })}
        disabled={locked || Boolean(form.clearKey)}
      />
      {slot?.hasKey && (
        <Checkbox
          label="Hapus key"
          checked={Boolean(form.clearKey)}
          onChange={(e) => patch({ clearKey: e.currentTarget.checked })}
          disabled={locked}
        />
      )}
      <Group grow align="flex-start">
        <NumberInput
          label="Timeout (ms)"
          description={
            audio
              ? 'Rekaman panjang butuh waktu; maksimal 300 detik.'
              : speakers
                ? t.timeoutHint
                : undefined
          }
          placeholder="Bawaan"
          min={1000}
          max={speech ? AUDIO_TIMEOUT_MAX_MS : CHAT_TIMEOUT_MAX_MS}
          step={1000}
          allowDecimal={false}
          value={form.timeoutMs ?? ''}
          onChange={(v) => patch({ timeoutMs: v === '' ? null : Number(v) })}
          disabled={locked}
        />
        {!speech && (
          <NumberInput
            label="Maks token"
            placeholder="Bawaan"
            min={1}
            max={8000}
            step={500}
            allowDecimal={false}
            value={form.maxTokens ?? ''}
            onChange={(v) => patch({ maxTokens: v === '' ? null : Number(v) })}
            disabled={locked}
          />
        )}
      </Group>
      {!speech && (
        <AiCompatSwitch
          checked={Boolean(form.systemInUser)}
          onChange={(systemInUser) => patch({ systemInUser })}
          disabled={locked}
        />
      )}
      <Switch
        label="Slot aktif"
        description={
          speakers ? t.slot.disabledHint : 'Bila dinonaktifkan, fitur ini memakai Default atau env.'
        }
        checked={form.enabled}
        onChange={(e) => patch({ enabled: e.currentTarget.checked })}
        disabled={locked}
      />
      <Group gap="xs" wrap="wrap" justify="flex-end">
        {slot && (
          <Button variant="subtle" color="danger" onClick={() => actions.confirmRemove(row)}>
            Hapus slot
          </Button>
        )}
        <Button
          variant="default"
          loading={actions.testingFeature === row.feature}
          disabled={locked || incomplete}
          onClick={() => void actions.runTest(row.feature, { ...payload(), enabled: undefined })}
        >
          Uji koneksi
        </Button>
        <Button
          loading={actions.save.loading}
          disabled={locked || incomplete}
          onClick={() => void onSave()}
        >
          Simpan pengaturan
        </Button>
      </Group>
      {speakers && withSample && (
        <AiSpeakerSamplePanel ready={Boolean(slot?.enabled && slot.hasKey) && !locked} />
      )}
    </Stack>
  );
}

/** Drawer with the provider settings of one feature; remounts per feature so the form starts fresh. */
export function AiProviderForm(props: Props) {
  const { row, onClose, titlePrefix = 'Atur AI' } = props;
  return (
    <Drawer
      opened={row !== null}
      onClose={onClose}
      position="right"
      size="md"
      title={row ? `${titlePrefix} — ${row.label}` : ''}
      padding="md"
    >
      {row && <FormBody key={row.feature} {...props} row={row} />}
    </Drawer>
  );
}
