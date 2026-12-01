import { Box, Group, Loader, Paper, SegmentedControl, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { type Locale, localeCookie } from '@server/locale';
import { useMutation } from '@tanstack/react-query';
import { useRevalidator } from 'react-router';
import { notify } from '~/components/ui/notify';
import { LOCALES, NAMESPACES, useLocale, useT } from '~/i18n';
import { patchMyProfile } from '~/lib/profile-api';

const SAVED_BY_LOCALE: Record<Locale, string> = {
  id: NAMESPACES.account.id.language.saved,
  en: NAMESPACES.account.en.language.saved,
};

/** Writes the language cookie on this device; the root loader reads it on the next render. */
function writeLocaleCookie(locale: Locale) {
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API is missing in Safari < 18.4 and Firefox; this is a plain display preference
  document.cookie = localeCookie(locale);
}

/**
 * Language preference ("Bahasa / Language"). For a signed-in user the profile is the source of truth
 * (it follows the account to every device); the cookie only serves logged-out visits. The cookie is
 * still written first so a failed request can be rolled back, then the profile is saved and the loaders re-run.
 */
export function LanguageCard() {
  const COPY = useT('account').language;
  const current = useLocale();
  const revalidator = useRevalidator();
  const save = useMutation({
    mutationFn: async (next: Locale) => {
      writeLocaleCookie(next);
      try {
        await patchMyProfile({ locale: next });
      } catch (err) {
        // Put the cookie back so this device does not drift from the saved profile.
        writeLocaleCookie(current);
        throw err;
      }
      await revalidator.revalidate();
    },
    // The copy used here is the one of the language just chosen, so the toast is read in it.
    onSuccess: (_data, next) =>
      notifications.show({ color: 'teal', message: SAVED_BY_LOCALE[next] }),
    onError: (err) => notify.fail(COPY.saveFailed, err),
  });

  return (
    <Paper withBorder p={{ base: 'md', md: 'lg' }}>
      <Stack gap="sm">
        <Box>
          <Group gap="xs" wrap="nowrap" miw={0}>
            <Text fw={700}>{COPY.label}</Text>
            {save.isPending && <Loader size="xs" />}
          </Group>
          <Text size="sm" c="dimmed">
            {COPY.description}
          </Text>
        </Box>
        <SegmentedControl
          aria-label={COPY.label}
          value={current}
          disabled={save.isPending}
          onChange={(value) => value !== current && save.mutate(value as Locale)}
          data={LOCALES.map((value) => ({ value, label: COPY[value] }))}
        />
      </Stack>
    </Paper>
  );
}
