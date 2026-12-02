import { Divider, Drawer, Stack, useMantineTheme } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useT } from '~/i18n';
import { assistantKeys, getAssistantStatus } from '~/lib/assistant-api';
import { Composer } from './Composer';
import { ConversationList } from './ConversationList';
import { MessageList } from './MessageList';
import { isQuotaUsedUp, QuotaNotice } from './QuotaNotice';
import { useAssistantChat } from './use-assistant-chat';

type Props = { opened: boolean; onClose: () => void };

/** Right-side assistant panel (full screen on phones): conversations, messages, quota and composer. */
export function AssistantDrawer({ opened, onClose }: Props) {
  const L = useT('assistant');
  const theme = useMantineTheme();
  const isMobile = useMediaQuery(`(max-width: ${theme.breakpoints.sm})`) ?? false;
  const [conversationId, setConversationId] = useState<string | null>(null);
  const select = useCallback((id: string | null) => setConversationId(id), []);
  const chat = useAssistantChat(conversationId, select);
  const status = useQuery({
    queryKey: assistantKeys.status(),
    queryFn: getAssistantStatus,
    enabled: opened,
  });
  const exceeded =
    chat.error?.code === 'AI_QUOTA_EXCEEDED' ? (chat.error.resetAt ?? '') : undefined;
  const off = status.data?.enabled === false;
  const usedUp = isQuotaUsedUp(status.data, exceeded);
  const blockedReason = off ? L.reasonOff : usedUp ? L.reasonQuota : null;

  function pick(id: string | null) {
    chat.reset();
    setConversationId(id);
  }

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={isMobile ? '100%' : 'lg'}
      title={L.title}
    >
      <Stack gap="md">
        <ConversationList enabled={opened} selectedId={conversationId} onSelect={pick} />
        <Divider />
        <MessageList
          conversationId={conversationId}
          enabled={opened}
          chat={chat}
          onNavigate={onClose}
        />
        <QuotaNotice status={status.data} exceededResetAt={exceeded} />
        <Composer
          streaming={chat.streaming}
          blockedReason={blockedReason}
          error={chat.error}
          onSend={chat.send}
          onStop={chat.stop}
          onRetry={chat.retry}
        />
      </Stack>
    </Drawer>
  );
}
