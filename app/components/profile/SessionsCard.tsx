import { Alert, Badge, Button, Group, Stack, Text, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation } from '@tanstack/react-query';
import { FiAlertCircle, FiLogOut, FiMonitor, FiSmartphone } from 'react-icons/fi';
import { confirmAction } from '~/components/ui/confirmAction';
import { notify } from '~/components/ui/notify';
import { useT } from '~/i18n';
import { authClient } from '~/lib/auth-client';
import { authErrorText } from '~/lib/auth-error';
import { type DeviceSession, describeSession, isCurrentSession } from '~/lib/profile-api';
import { useTimeFormat } from '~/lib/time-format';
import { SettingsCard } from '../settings/SettingsParts';

type Props = {
  sessions: DeviceSession[];
  currentToken: string | null | undefined;
  loading: boolean;
  /** Why the list could not be loaded; shown instead of the (wrong) "no sessions" line. */
  error?: string | null;
  onRetry?: () => void;
  onChanged: () => void;
};

/** Devices currently signed in; revoke one (with a confirmation) or all others. */
export function SessionsCard({
  sessions,
  currentToken,
  loading,
  error,
  onRetry,
  onChanged,
}: Props) {
  const t = useT('security').sessions;
  const common = useT('security').common;
  const { dateTime: formatDateTime, relative: formatRelative } = useTimeFormat();
  const others = sessions.filter((s) => !isCurrentSession(s, currentToken));
  const revokeOne = useMutation({
    mutationFn: async (token: string) => {
      const { error: err } = await authClient.revokeSession({ token });
      if (err) throw new Error(authErrorText(err, t.serverRefusedRetry));
    },
    onSuccess: () => {
      notifications.show({ color: 'teal', message: t.revokedOne });
      onChanged();
    },
    onError: (err) => notify.fail(t.revokeOneFailed, err),
  });
  const revokeOthers = useMutation({
    mutationFn: async () => {
      const { error: err } = await authClient.revokeOtherSessions();
      if (err) throw new Error(authErrorText(err, t.serverRefusedRetry));
    },
    onSuccess: () => {
      notifications.show({ color: 'teal', message: t.revokedOthers });
      onChanged();
    },
    onError: (err) => notify.fail(t.revokeOthersFailed, err),
  });

  const confirmOne = (s: DeviceSession) =>
    confirmAction({
      title: t.confirmOneTitle,
      body: t.confirmOneBody(describeSession(s.userAgent).summary),
      confirmLabel: t.confirmOneLabel,
      danger: true,
      onConfirm: () => revokeOne.mutate(s.token),
    });
  const confirmOthers = () =>
    confirmAction({
      title: t.confirmOthersTitle,
      body: t.confirmOthersBody(others.length),
      confirmLabel: t.confirmOthersLabel,
      danger: true,
      onConfirm: () => revokeOthers.mutate(),
    });

  return (
    <SettingsCard
      title={t.title}
      description={t.description}
      aside={
        others.length > 0 ? (
          <Button
            variant="light"
            color="red"
            leftSection={<FiLogOut size="1.25em" />}
            loading={revokeOthers.isPending}
            onClick={confirmOthers}
          >
            {t.revokeOthersButton(others.length)}
          </Button>
        ) : undefined
      }
    >
      {loading && (
        <Text size="sm" c="dimmed">
          {common.loading}
        </Text>
      )}
      {error && (
        <Alert color="red" icon={<FiAlertCircle size="1.25em" />} title={t.loadFailed}>
          <Group justify="space-between" wrap="wrap" gap="xs">
            <Text size="sm">{error}</Text>
            {onRetry && (
              <Button variant="light" color="red" onClick={onRetry}>
                {common.retry}
              </Button>
            )}
          </Group>
        </Alert>
      )}
      {!loading && !error && sessions.length === 0 && (
        <Text size="sm" c="dimmed">
          {t.empty}
        </Text>
      )}
      <Stack gap="sm">
        {sessions.map((s) => {
          const d = describeSession(s.userAgent);
          const current = isCurrentSession(s, currentToken);
          const Icon = d.device === 'Mobile' || d.device === 'Tablet' ? FiSmartphone : FiMonitor;
          return (
            <Group key={s.id} justify="space-between" wrap="wrap" gap="xs">
              <Group gap="sm" wrap="nowrap" miw={0} flex={1}>
                {/* A react-icons SVG takes no Mantine style props. */}
                <Icon size="1.25em" style={{ flexShrink: 0, opacity: 0.7 }} />
                <Stack gap={0} miw={0}>
                  <Group gap="xs" wrap="wrap">
                    <Text size="sm" fw={500} lh={1.3}>
                      {d.summary}
                    </Text>
                    {current && (
                      <Badge variant="light" color="teal">
                        {t.thisDevice}
                      </Badge>
                    )}
                  </Group>
                  <Tooltip
                    label={t.signedIn(
                      formatDateTime(String(s.createdAt)),
                      formatDateTime(String(s.expiresAt)),
                    )}
                    withArrow
                  >
                    <Text size="xs" c="dimmed" lh={1.3}>
                      {s.ipAddress ?? t.unknownIp} · {t.active(formatRelative(String(s.updatedAt)))}
                    </Text>
                  </Tooltip>
                </Stack>
              </Group>
              {!current && (
                <Button
                  variant="subtle"
                  color="red"
                  loading={revokeOne.isPending && revokeOne.variables === s.token}
                  onClick={() => confirmOne(s)}
                >
                  {t.revokeOne}
                </Button>
              )}
            </Group>
          );
        })}
      </Stack>
    </SettingsCard>
  );
}
