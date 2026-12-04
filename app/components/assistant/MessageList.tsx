import { Alert, Button, Loader, Stack, Text } from '@mantine/core';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useT } from '~/i18n';
import { assistantKeys, listMessages } from '~/lib/assistant-api';
import { MessageBubble } from './MessageBubble';
import type { ChatState } from './use-assistant-chat';

type Props = {
  conversationId: string | null;
  enabled: boolean;
  chat: ChatState;
  onNavigate: () => void;
};

/** Saved messages of the open conversation plus the live (streaming) turn; intro text when new. */
export function MessageList({ conversationId, enabled, chat, onNavigate }: Props) {
  const L = useT('assistant');
  const q = useInfiniteQuery({
    queryKey: assistantKeys.messages(conversationId ?? ''),
    queryFn: ({ pageParam }) => listMessages(conversationId as string, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: enabled && conversationId !== null,
  });
  // Page order is the server's choice (older pages follow the cursor); sort so display is always chronological.
  const saved = [...(q.data?.pages.flatMap((p) => p.items) ?? [])].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const live = chat.pendingUser !== null;
  const endRef = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on every new text, not on object identity
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [saved.length, chat.streamText, chat.pendingUser]);

  if (conversationId === null && !live) {
    return (
      <Text c="dimmed" size="sm">
        {L.intro}
      </Text>
    );
  }
  return (
    <Stack gap="sm">
      {q.isPending && conversationId !== null && <Loader size="sm" mx="auto" />}
      {q.isError && (
        <Alert color="red" variant="light">
          {L.loadFailed}
          <Button size="xs" variant="subtle" onClick={() => q.refetch()}>
            {L.retry}
          </Button>
        </Alert>
      )}
      {q.hasNextPage && (
        <Button
          variant="subtle"
          size="xs"
          loading={q.isFetchingNextPage}
          onClick={() => q.fetchNextPage()}
        >
          {L.loadOlderMessages}
        </Button>
      )}
      {saved.map((m) => (
        <MessageBubble
          key={m.id}
          author={m.role}
          text={m.content}
          links={m.links}
          onNavigate={onNavigate}
        />
      ))}
      {live && chat.pendingUser !== null && (
        <>
          <MessageBubble author="user" text={chat.pendingUser} />
          {(chat.streamText || chat.streaming) && (
            <MessageBubble
              author="assistant"
              text={chat.streamText || '…'}
              links={chat.links}
              stopped={chat.stopped}
              onNavigate={onNavigate}
            />
          )}
        </>
      )}
      <div ref={endRef} />
    </Stack>
  );
}
