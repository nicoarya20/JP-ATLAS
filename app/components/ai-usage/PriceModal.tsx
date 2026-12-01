import { Button, Group, Modal, NumberInput, Stack, TextInput } from '@mantine/core';
import { useEffect, useState } from 'react';
import { audioPriceFor } from '~/lib/ai-audio-prices';
import type { ModelPrice, PriceInput } from '~/lib/ai-usage-api';

type Props = {
  opened: boolean;
  /** The price being edited; null adds a new one. */
  editing: ModelPrice | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (input: PriceInput) => void;
};

const MAX_PRICE = 100000;
const AUDIO_DECIMALS = 6;

/** Modal form to add or edit the USD-per-million-token price of one model. */
export function PriceModal({ opened, editing, loading, onClose, onSubmit }: Props) {
  const [model, setModel] = useState('');
  const [input, setInput] = useState<number | string>('');
  const [output, setOutput] = useState<number | string>('');
  const [audio, setAudio] = useState<number | string>('');
  useEffect(() => {
    if (!opened) return;
    setModel(editing?.model ?? '');
    setInput(editing?.inputUsdPerMtok ?? '');
    setOutput(editing?.outputUsdPerMtok ?? '');
    setAudio(editing?.usdPerAudioMinute ?? '');
  }, [opened, editing]);
  // Typing a known speech model fills an empty audio price with the published one.
  const changeModel = (value: string) => {
    setModel(value);
    const known = audioPriceFor(value);
    if (audio === '' && known !== null) setAudio(known);
  };
  const valid = model.trim() !== '' && input !== '' && output !== '';
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={editing ? 'Ubah tarif model' : 'Tambah tarif model'}
    >
      <Stack gap="sm">
        <TextInput
          label="Nama model"
          description="Harus sama dengan nama model di pengaturan provider."
          value={model}
          onChange={(e) => changeModel(e.currentTarget.value)}
          data-autofocus
        />
        <NumberInput
          label="Harga input (USD per 1 juta token)"
          min={0}
          max={MAX_PRICE}
          decimalScale={4}
          value={input}
          onChange={setInput}
          inputMode="decimal"
        />
        <NumberInput
          label="Harga output (USD per 1 juta token)"
          min={0}
          max={MAX_PRICE}
          decimalScale={4}
          value={output}
          onChange={setOutput}
          inputMode="decimal"
        />
        <NumberInput
          label="Harga per menit audio (USD)"
          description="Opsional. Isi hanya untuk model suara ke teks; terisi otomatis untuk model yang dikenal."
          min={0}
          max={MAX_PRICE}
          decimalScale={AUDIO_DECIMALS}
          value={audio}
          onChange={setAudio}
          inputMode="decimal"
        />
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            Batal
          </Button>
          <Button
            loading={loading}
            disabled={!valid}
            onClick={() =>
              onSubmit({
                model: model.trim(),
                inputUsdPerMtok: Number(input),
                outputUsdPerMtok: Number(output),
                usdPerAudioMinute: audio === '' ? null : Number(audio),
              })
            }
          >
            Simpan tarif
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
