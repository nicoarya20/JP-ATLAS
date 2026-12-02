/**
 * The photos of the minutes under the editor (05-events #7): thumbnail, read status, the text read,
 * "Sisipkan lagi", and "Hapus foto" behind a T2 dialog (the photo is gone for good; the text already
 * inserted stays). Raw photos are removed automatically after their retention date, shown per photo.
 */
import {
  Badge,
  Box,
  Button,
  Group,
  Image,
  Paper,
  Spoiler,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import type { EventNoteSourceStatus } from '@server/pm/enums';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FiCamera, FiCornerDownLeft, FiTrash2 } from 'react-icons/fi';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { longDate } from '~/components/tasks/task-draft';
import { confirmAction } from '~/components/ui/confirmAction';
import { EmptyState } from '~/components/ui/EmptyState';
import { useLocale, useT } from '~/i18n';
import { dayKeyOf } from '~/lib/events-format';
import {
  deleteNotePhoto,
  fetchNotePhotos,
  type NoteSourceView,
  photoKeys,
} from '~/lib/events-photos-api';
import { useApiMutation } from '~/lib/use-api-mutation';
import { photoBlock } from './PhotoToTextButton';

const STATUS_COLOR: Record<EventNoteSourceStatus, string> = {
  pending: 'gray',
  done: 'ok',
  failed: 'danger',
};
const THUMB_SIZE = 96;

type Props = {
  eventId: string;
  timeZone: string;
  initial: NoteSourceView[];
  loadedAt: number;
  /** The viewer may write the minutes, so "Sisipkan lagi" is offered. */
  canWrite: boolean;
  viewerId: string;
  /** The viewer manages the event (creator, project manager, Admin) and may delete any photo. */
  canManage: boolean;
  onInsert: (block: string) => void;
};

type ItemProps = Omit<Props, 'initial' | 'loadedAt' | 'viewerId' | 'canManage'> & {
  photo: NoteSourceView;
  index: number;
  canDelete: boolean;
};

function PhotoItem({ photo, index, eventId, timeZone, canWrite, canDelete, onInsert }: ItemProps) {
  const C = useT('eventOutcomes').outcomes;
  const locale = useLocale();
  const queryClient = useQueryClient();
  const remove = useApiMutation({
    mutationFn: () => deleteNotePhoto(eventId, photo.id),
    successMessage: C.photoDeleted,
    errorTitle: C.photoDeleteFailed,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: photoKeys.list(eventId) }),
  });
  const askDelete = () =>
    confirmAction({
      title: C.deletePhotoTitle,
      body: C.deletePhotoBody,
      confirmLabel: C.deletePhoto,
      danger: true,
      onConfirm: () => void remove.run(undefined),
    });
  const deleteDay = longDate(dayKeyOf(photo.deleteRawAfter, timeZone), locale);
  return (
    <Paper withBorder p="sm">
      {/* nowrap is safe: the text column has minWidth 0 and the thumbnail keeps its fixed size. */}
      <Group align="flex-start" wrap="nowrap" gap="sm">
        <Box w={THUMB_SIZE} style={{ flexShrink: 0 }}>
          {photo.imageUrl ? (
            <Image
              src={photo.imageUrl}
              alt={C.photoAlt(index + 1)}
              w={THUMB_SIZE}
              h={THUMB_SIZE}
              fit="cover"
              radius="sm"
            />
          ) : (
            <Text size="xs" c="dimmed">
              {C.photoRawGone}
            </Text>
          )}
        </Box>
        <Stack gap={6} miw={0} style={{ flex: 1 }}>
          <Group gap="xs" wrap="wrap">
            <Badge variant="light" color={STATUS_COLOR[photo.status]} tt="none">
              {C.photoStatus[photo.status]}
            </Badge>
            {photo.imageUrl && (
              <Text size="xs" c="dimmed">
                {C.photoAutoDelete(deleteDay)}
              </Text>
            )}
          </Group>
          {photo.transcript ? (
            <Spoiler maxHeight={72} showLabel={C.showAll} hideLabel={C.hideAll}>
              <Text size="sm" style={WRAP_PRE_ANYWHERE}>
                {photo.transcript}
              </Text>
            </Spoiler>
          ) : (
            <Text size="sm" c="dimmed">
              {C.noTranscript}
            </Text>
          )}
          <Group gap="xs" wrap="wrap">
            {canWrite && photo.transcript && (
              <Button
                variant="light"
                leftSection={<FiCornerDownLeft size="1.25em" aria-hidden />}
                onClick={() =>
                  photo.transcript &&
                  onInsert(photoBlock(photo.createdAt, timeZone, photo.transcript, locale))
                }
              >
                {C.insertAgain}
              </Button>
            )}
            {canDelete && (
              <Button
                variant="subtle"
                color="danger"
                leftSection={<FiTrash2 size="1.25em" aria-hidden />}
                loading={remove.loading}
                onClick={askDelete}
              >
                {C.deletePhoto}
              </Button>
            )}
          </Group>
        </Stack>
      </Group>
    </Paper>
  );
}

export function NotePhotoList({ initial, loadedAt, viewerId, canManage, ...rest }: Props) {
  const C = useT('eventOutcomes').outcomes;
  const { data: photos = [] } = useQuery({
    queryKey: photoKeys.list(rest.eventId),
    queryFn: () => fetchNotePhotos(rest.eventId),
    initialData: initial,
    initialDataUpdatedAt: loadedAt,
  });
  return (
    <Stack gap="xs">
      <Title order={3}>{C.photosTitle}</Title>
      {photos.length === 0 ? (
        <EmptyState icon={FiCamera} title={C.photosEmpty} description={C.photosEmptyHint} />
      ) : (
        photos.map((photo, index) => (
          <PhotoItem
            key={photo.id}
            {...rest}
            photo={photo}
            index={index}
            canDelete={canManage || photo.uploadedBy?.id === viewerId}
          />
        ))
      )}
    </Stack>
  );
}
