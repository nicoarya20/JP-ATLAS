import { Anchor, Box, Center, Group, MantineProvider, Stack, Text } from '@mantine/core';
import { FiZap } from 'react-icons/fi';
import { Link, useRouteLoaderData } from 'react-router';
import { LocaleProvider, useLocale } from '~/i18n';
import { NAMESPACES } from '~/i18n/registry';
import { isLocale } from '~/i18n/types';
import { describeError } from '~/lib/error-page';
import { buildTheme } from '~/lib/theme';
import { cssVariablesResolver } from '~/lib/theme-vars';
import { ErrorPanel } from './ErrorPanel';

/** The root boundary has no loader data, so it renders at the normal text size. */
const ERROR_THEME = buildTheme(1);

type Props = { error: unknown; appName?: string };

/**
 * Standalone error page for the root boundary (no app shell available):
 * brings its own MantineProvider because the boundary renders outside <App />.
 */
export function ErrorPage({ error, appName = 'Simple PM' }: Props) {
  // The boundary renders outside <App />, so it reads the root loader's language itself when it has one.
  const rootLocale = useRouteLoaderData<{ locale?: unknown }>('root')?.locale;
  const inherited = useLocale();
  const locale = isLocale(rootLocale) ? rootLocale : inherited;
  const info = describeError(error, import.meta.env.DEV, locale);
  return (
    <LocaleProvider locale={locale}>
      <MantineProvider
        theme={ERROR_THEME}
        cssVariablesResolver={cssVariablesResolver}
        defaultColorScheme="auto"
      >
        <Center mih="100vh" p={{ base: 'md', md: 'xl' }}>
          <Stack gap="xl" w="100%" maw={560}>
            <Group justify="center" gap="xs">
              <Anchor component={Link} to="/" c="inherit" underline="never">
                <Group gap="xs">
                  <FiZap size={18} />
                  <Text fw={700}>{appName}</Text>
                </Group>
              </Anchor>
            </Group>
            <ErrorPanel info={info} />
            <Box ta="center">
              <Text size="xs" c="dimmed">
                {NAMESPACES.common[locale].errorPage.help}
              </Text>
            </Box>
          </Stack>
        </Center>
      </MantineProvider>
    </LocaleProvider>
  );
}
