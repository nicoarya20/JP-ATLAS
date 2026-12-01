import { Box, Stack } from '@mantine/core';
import { listLogins } from '@server/api/analytics-logins.query';
import { hasGoogleAuth, isProd } from '@server/env';
import { requireUser } from '@server/guard';
import { isAdminRole } from '@server/permissions';
import { getNotificationPrefs } from '@server/profile/notification-prefs.service';
import { getProfile } from '@server/profile/profile.service';
import { getSettings } from '@server/settings';
import { resolveTextSize } from '@server/text-size.loader';
import { data } from 'react-router';
import { AccountSummaryCard } from '~/components/account/AccountSummaryCard';
import { AdvancedSettings } from '~/components/account/AdvancedSettings';
import { AppearanceCard } from '~/components/account/AppearanceCard';
import { LanguageCard } from '~/components/account/LanguageCard';
import { NotificationsCard } from '~/components/account/NotificationsCard';
import { SettingsSection } from '~/components/account/SettingsSection';
import { SignOutButton } from '~/components/account/SignOutButton';
import { TeamSettingsCard } from '~/components/account/TeamSettingsCard';
import { LeaveSections } from '~/components/leave/LeaveSections';
import { PageHeader } from '~/components/ui/PageHeader';
import { metaMessages, useT } from '~/i18n';
import { useApp } from '~/lib/app-context';
import { useSession } from '~/lib/auth-client';
import { toJson } from '~/lib/loader-json';
import type { LoginRow } from '~/lib/login-logs-api';
import { loginAuthMode } from '~/lib/login-mode';
import type { MyProfile, NotificationPrefs } from '~/lib/profile-api';
import type { Route } from './+types/settings';
import { loadLeavePage } from './settings.leave.server';

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: `${metaMessages('account', matches).settingsTitle} — Simple PM` }];
}

const HISTORY = 8;

/**
 * Profile, text size, notification switches, leave and the moved /profile cards. Every permission is
 * decided here, so the page never compares a role: anyone may delete their own account (owner
 * decision 28 Nov 2026, P9 P-1) but never while impersonating (Q9); only Admin and Super-admin see
 * the link to the team settings (M09); the password cards follow the effective email sign-in mode.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const auth = await requireUser(request);
  const [profile, notificationPrefs, logins, settings, textSize, leave] = await Promise.all([
    getProfile(auth.user.id),
    getNotificationPrefs(auth.user.id),
    listLogins({ userId: auth.user.id, limit: String(HISTORY) }),
    getSettings(),
    resolveTextSize(request),
    loadLeavePage(auth),
  ]);
  if (!profile) throw data('Profil tidak ditemukan', { status: 404 });
  return {
    profile: profile satisfies MyProfile,
    textSize,
    notificationPrefs: notificationPrefs satisfies NotificationPrefs,
    logins: toJson<{ rows: LoginRow[]; total: number }>(logins),
    leave,
    flags: {
      emailAuthEnabled: loginAuthMode(isProd, settings).emailAuthEnabled,
      googleEnabled: hasGoogleAuth,
      canDeleteAccount: !auth.impersonatedBy,
      canManageTeam: isAdminRole(auth.role),
    },
  };
}

export default function Settings({ loaderData }: Route.ComponentProps) {
  const t = useT('account');
  const { user: ctxUser, role } = useApp();
  const { data: session } = useSession();
  const user = session?.user ?? ctxUser;
  const currentToken = (session?.session as { token?: string } | undefined)?.token;

  return (
    <Stack gap="lg" p={{ base: 'sm', md: 'md' }} maw={880} w="100%">
      <PageHeader title={t.settingsTitle} description={t.settingsIntro} />
      <SettingsSection title={t.account.section}>
        <AccountSummaryCard profile={loaderData.profile} image={user.image ?? null} />
      </SettingsSection>
      <SettingsSection title={t.appearance.title}>
        <Stack gap="md">
          <AppearanceCard textSize={loaderData.textSize} />
          <LanguageCard />
        </Stack>
      </SettingsSection>
      <SettingsSection title={t.notifications.title}>
        <NotificationsCard initial={loaderData.notificationPrefs} />
      </SettingsSection>
      {loaderData.flags.canManageTeam && (
        <SettingsSection title={t.teamSettings.title}>
          <TeamSettingsCard />
        </SettingsSection>
      )}
      <LeaveSections leave={loaderData.leave} />
      <Box>
        <SignOutButton />
      </Box>
      <AdvancedSettings
        email={loaderData.profile.email}
        role={role}
        logins={loaderData.logins}
        currentToken={currentToken}
        flags={loaderData.flags}
      />
    </Stack>
  );
}
