import { Button, Group, Modal, NumberInput, Stack, TextInput } from '@mantine/core';
import { useEffect, useState } from 'react';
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

/** Modal form to add or edit the USD-per-million-token price of one model. */
export function PriceModal({ opened, editing, loading, onClose, onSubmit }: Props) {
  const [model, setModel] = useState('');
  const [input, setInput] = useState<number | string>('');
  const [output, setOutput] = useState<number | string>('');
  useEffect(() => {
    if (!opened) return;
    setModel(editing?.model ?? '');
    setInput(editing?.inputUsdPerMtok ?? '');
    setOutput(editing?.outputUsdPerMtok ?? '');
  }, [opened, editing]);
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
          onChange={(e) => setModel(e.currentTarget.value)}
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
