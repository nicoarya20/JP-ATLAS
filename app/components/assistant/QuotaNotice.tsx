import { Alert, Text } from '@mantine/core';
import type { AssistantStatus } from '@server/assistant/assistant.dto';
import { FiInfo, FiSlash } from 'react-icons/fi';
import { useLocale, useT } from '~/i18n';
import { quotaMessage, usageText } from './assistant-format';

type Props = {
  status: AssistantStatus | undefined;
  /** Reset time from a 403 AI_QUOTA_EXCEEDED, when the status has not caught up yet. */
  exceededResetAt?: string;
};

/** True when the user can no longer send messages today. */
export function isQuotaUsedUp(status: AssistantStatus | undefined, exceeded?: string): boolean {
  return (
    Boolean(exceeded) || (status !== undefined && status.limit > 0 && status.used >= status.limit)
  );
}

/** Shows the assistant-off alert, the quota-reached alert, or the quiet "x/limit" usage line. */
export function QuotaNotice({ status, exceededResetAt }: Props) {
  const L = useT('assistant');
  const locale = useLocale();
  if (status && !status.enabled) {
    return (
      <Alert color="gray" icon={<FiSlash size="1.25em" />} title={L.offTitle}>
        {L.offBody}
      </Alert>
    );
  }
  if (isQuotaUsedUp(status, exceededResetAt)) {
    return (
      <Alert color="orange" icon={<FiInfo size="1.25em" />}>
        {quotaMessage(exceededResetAt ?? status?.resetAt, locale)}
      </Alert>
    );
  }
  if (!status) return null;
  return (
    <Text size="xs" c="dimmed">
      {usageText(status.used, status.limit, locale)}
    </Text>
  );
}
