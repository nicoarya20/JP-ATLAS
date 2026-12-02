import { ActionIcon, Alert, Button, Group, Loader, NavLink, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { useT } from '~/i18n';
import { assistantKeys, deleteConversation, listConversations } from '~/lib/assistant-api';

type Props = {
  enabled: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

/** Lists the user's conversations with "new" and delete (T2 confirm) actions. */
export function ConversationList({ enabled, selectedId, onSelect }: Props) {
  const L = useT('assistant');
  const qc = useQueryClient();
  const q = useInfiniteQuery({
    queryKey: assistantKeys.conversations(),
    queryFn: ({ pageParam }) => listConversations(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  });
  const remove = useMutation({
    mutationFn: deleteConversation,
    onSuccess: (_d, id) => {
      notifications.show({ color: 'teal', message: L.deleted });
      if (id === selectedId) onSelect(null);
      qc.invalidateQueries({ queryKey: assistantKeys.conversations() });
    },
    onError: (e) => notifications.show({ color: 'red', message: e.message || L.deleteFailed }),
  });

  function confirmDelete(id: string) {
    modals.openConfirmModal({
      title: L.deleteTitle,
      centered: true,
      children: <Text size="sm">{L.deleteBody}</Text>,
      labels: { confirm: L.deleteConversation, cancel: L.cancel },
      confirmProps: { color: 'red' },
      onConfirm: () => remove.mutate(id),
    });
  }

  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Stack gap="xs">
      <Button variant="light" leftSection={<FiPlus size="1.25em" />} onClick={() => onSelect(null)}>
        {L.newConversation}
      </Button>
      {q.isPending && enabled && <Loader size="sm" mx="auto" />}
      {q.isError && (
        <Alert color="red" variant="light">
          {L.loadFailed}
          <Button size="xs" variant="subtle" onClick={() => q.refetch()}>
            {L.retry}
          </Button>
        </Alert>
      )}
      {q.isSuccess && items.length === 0 && (
        <Text size="sm" c="dimmed">
          {L.noConversations}
        </Text>
      )}
      {items.map((c) => (
        <Group key={c.id} gap="xs" wrap="nowrap">
          <NavLink
            style={{ minWidth: 0, flex: 1 }}
            active={c.id === selectedId}
            label={c.title || L.untitled}
            onClick={() => onSelect(c.id)}
          />
          <ActionIcon
            style={{ flexShrink: 0 }}
            variant="subtle"
            color="red"
            aria-label={`${L.deleteConversation}: ${c.title || L.untitled}`}
            loading={remove.isPending && remove.variables === c.id}
            onClick={() => confirmDelete(c.id)}
          >
            <FiTrash2 size="1.25em" />
          </ActionIcon>
        </Group>
      ))}
      {q.hasNextPage && (
        <Button
          variant="subtle"
          size="xs"
          loading={q.isFetchingNextPage}
          onClick={() => q.fetchNextPage()}
        >
          {L.loadMoreConversations}
        </Button>
      )}
    </Stack>
  );
}
