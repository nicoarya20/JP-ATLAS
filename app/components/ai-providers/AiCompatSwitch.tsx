import { Switch } from '@mantine/core';
import { useT } from '~/i18n';

type Props = { checked: boolean; disabled?: boolean; onChange: (next: boolean) => void };

/** "Mode kompatibel" switch of a chat slot: sends the system prompt inside the first user message. */
export function AiCompatSwitch({ checked, disabled, onChange }: Props) {
  const t = useT('aiCompat');
  return (
    <Switch
      label={t.label}
      description={t.description}
      checked={checked}
      onChange={(e) => onChange(e.currentTarget.checked)}
      disabled={disabled}
    />
  );
}
