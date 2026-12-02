import { Avatar, Button, FileButton, Group, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useMutation } from '@tanstack/react-query';
import { useT } from '~/i18n';
import { AVATAR_ACCEPT, AVATAR_MAX_MB, removeAvatar, uploadAvatar } from '~/lib/avatar-api';

const MAX_BYTES = AVATAR_MAX_MB * 1024 * 1024;

/** Profile photo: upload to object storage or remove (with confirmation). */
export function AvatarField({
  image,
  name,
  onChanged,
  uploadLabel,
}: {
  image: string | null;
  name: string;
  onChanged: () => void;
  /** Text of the pick button; the edit screen says "Ganti foto". */
  uploadLabel?: string;
}) {
  const t = useT('security').avatar;
  const common = useT('security').common;
  const fail = (title: string) => (e: Error) =>
    notifications.show({ color: 'red', title, message: e.message });
  const upload = useMutation({
    mutationFn: uploadAvatar,
    onSuccess: () => {
      notifications.show({ color: 'teal', message: t.uploaded });
      onChanged();
    },
    onError: fail(t.uploadFailed),
  });
  const remove = useMutation({
    mutationFn: removeAvatar,
    onSuccess: () => {
      notifications.show({ color: 'teal', message: t.removed });
      onChanged();
    },
    onError: fail(t.removeFailed),
  });

  const pick = (file: File | null) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      notifications.show({
        color: 'red',
        title: t.tooLargeTitle,
        message: t.tooLargeBody(AVATAR_MAX_MB),
      });
      return;
    }
    upload.mutate(file);
  };

  const confirmRemove = () =>
    modals.openConfirmModal({
      title: t.confirmTitle,
      children: <Text size="sm">{t.confirmBody}</Text>,
      labels: { confirm: t.confirmLabel, cancel: common.cancel },
      confirmProps: { color: 'red' },
      onConfirm: () => remove.mutate(),
    });

  const busy = upload.isPending || remove.isPending;
  return (
    <Group gap="md" wrap="wrap" align="center">
      <Avatar
        src={image}
        radius="xl"
        size={64}
        name={name}
        color="initials"
        imageProps={{ referrerPolicy: 'no-referrer' }}
      />
      <Stack gap="xs" miw={0}>
        <Group gap="xs" wrap="wrap">
          <FileButton onChange={pick} accept={AVATAR_ACCEPT} disabled={busy}>
            {(props) => (
              <Button {...props} variant="light" loading={upload.isPending}>
                {uploadLabel ?? t.upload}
              </Button>
            )}
          </FileButton>
          {image && (
            <Button
              variant="subtle"
              color="red"
              onClick={confirmRemove}
              loading={remove.isPending}
              disabled={upload.isPending}
            >
              {t.remove}
            </Button>
          )}
        </Group>
        <Text size="xs" c="dimmed">
          {t.formats(AVATAR_MAX_MB)}
        </Text>
      </Stack>
    </Group>
  );
}
