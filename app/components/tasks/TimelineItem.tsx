/**
 * One entry of the task timeline: a comment (own ones can be changed or removed; a project manager
 * or Admin may also remove other people's, from `can.moderateComment`, T-07) or an activity line.
 */
import { ActionIcon, Button, Group, Menu, Paper, Stack, Text, Textarea } from '@mantine/core';
import { useState } from 'react';
import { FiEdit2, FiMoreHorizontal, FiTrash2 } from 'react-icons/fi';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { confirmAction } from '~/components/ui/confirmAction';
import { DateText } from '~/components/ui/DateText';
import { useLocale } from '~/i18n';
import type { TimelineEntry } from '~/lib/tasks-api';
import { TimelineText } from './TimelineText';
import { useTaskCopy } from './task-copy';
import { activityDetail, activityText } from './task-timeline';
import { useCommentActions } from './useTaskBodyActions';

type Props = {
  entry: TimelineEntry;
  taskRef: string;
  viewerId: string;
  canComment: boolean;
  /** From `can.moderateComment`: may remove a comment someone else wrote. */
  canModerate?: boolean;
};

export type CommentAction = 'edit' | 'delete';

/** What the ⋯ menu of a comment offers: change and remove for the author, remove only for a moderator. */
export function commentActions(own: boolean, canModerate: boolean): CommentAction[] {
  if (own) return ['edit', 'delete'];
  return canModerate ? ['delete'] : [];
}

/** The author's name; an account that was removed arrives as a null id with an Indonesian stand-in name. */
const authorName = (entry: TimelineEntry, former: string) =>
  entry.author.id === null ? former : entry.author.name;

function Byline({ entry, extra }: { entry: TimelineEntry; extra?: string }) {
  const { TIMELINE_COPY } = useTaskCopy();
  return (
    <Group gap="xs" wrap="wrap">
      <Text size="sm" fw={600}>
        {authorName(entry, TIMELINE_COPY.formerMember)}
      </Text>
      <DateText value={entry.at} mode="relative" />
      {extra && (
        <Text size="xs" c="dimmed">
          {extra}
        </Text>
      )}
    </Group>
  );
}

function CommentView({
  entry,
  taskRef,
  actions,
}: {
  entry: Extract<TimelineEntry, { kind: 'comment' }>;
  taskRef: string;
  actions: CommentAction[];
}) {
  const { TIMELINE_COPY: COPY, COMMENT_COPY } = useTaskCopy();

  const ownComment = actions.includes('edit');
  const { edit, remove } = useCommentActions(taskRef);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(entry.body);
  const save = async () => {
    const res = await edit.run({ id: entry.id, body: draft });
    if (res.ok) setEditing(false);
  };
  const askRemove = () =>
    confirmAction({
      title: COPY.deleteTitle,
      // Someone else's words: say whose, so the moderator knows the whole team loses them (T2).
      body: ownComment
        ? COPY.deleteBody
        : COPY.moderateDeleteBody(authorName(entry, COPY.formerMember)),
      confirmLabel: COPY.deleteComment,
      danger: true,
      onConfirm: () => void remove.run(entry.id),
    });
  return (
    <Paper withBorder p="sm">
      <Stack gap="xs">
        {/* nowrap is safe: the byline wraps itself beside one 44px icon button. */}
        <Group justify="space-between" wrap="nowrap" align="flex-start" gap="xs">
          <Byline entry={entry} extra={entry.editedAt ? COPY.edited : undefined} />
          {actions.length > 0 && !editing && (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={COPY.commentMenu}
                  flex="0 0 auto"
                >
                  <FiMoreHorizontal size="1.25em" aria-hidden />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {ownComment && (
                  <Menu.Item
                    leftSection={<FiEdit2 size="1.25em" aria-hidden />}
                    onClick={() => setEditing(true)}
                  >
                    {COPY.editComment}
                  </Menu.Item>
                )}
                <Menu.Item
                  color="danger"
                  leftSection={<FiTrash2 size="1.25em" aria-hidden />}
                  onClick={askRemove}
                >
                  {COPY.deleteComment}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          )}
        </Group>
        {editing ? (
          <Stack gap="xs">
            <Textarea
              aria-label={COMMENT_COPY.label}
              autosize
              minRows={2}
              maxRows={8}
              value={draft}
              onChange={(e) => setDraft(e.currentTarget.value)}
            />
            <Group gap="xs" wrap="wrap">
              <Button loading={edit.loading} disabled={draft.trim() === ''} onClick={save}>
                {COPY.saveComment}
              </Button>
              <Button
                variant="default"
                onClick={() => {
                  setEditing(false);
                  setDraft(entry.body);
                }}
              >
                {COPY.cancel}
              </Button>
            </Group>
          </Stack>
        ) : (
          <TimelineText text={entry.body} />
        )}
      </Stack>
    </Paper>
  );
}

export function TimelineItem({ entry, taskRef, viewerId, canComment, canModerate }: Props) {
  const locale = useLocale();
  const { TIMELINE_COPY } = useTaskCopy();
  if (entry.kind === 'comment') {
    const own = canComment && entry.author.id !== null && entry.author.id === viewerId;
    const actions = commentActions(own, canModerate === true);
    return <CommentView entry={entry} taskRef={taskRef} actions={actions} />;
  }
  const detail = activityDetail(entry, locale);
  return (
    <Stack gap={4} px="xs">
      <Group gap="xs" wrap="wrap">
        <Text size="sm" c="dimmed">
          <Text span fw={600} inherit>
            {authorName(entry, TIMELINE_COPY.formerMember)}
          </Text>{' '}
          {activityText(entry, locale)}
        </Text>
        <DateText value={entry.at} mode="relative" />
      </Group>
      {detail && (
        <Text size="xs" c="dimmed" style={WRAP_PRE_ANYWHERE}>
          {detail}
        </Text>
      )}
    </Stack>
  );
}
