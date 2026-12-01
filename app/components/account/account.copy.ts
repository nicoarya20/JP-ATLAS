/** Indonesian copy for the account settings page, for code that cannot call `useT` (tests, non-React helpers); components read it through `useT('account')`. */
import { accountId } from '~/i18n/account.id';

export const SETTINGS_TITLE = accountId.settingsTitle;
export const SETTINGS_INTRO = accountId.settingsIntro;
export const ACCOUNT_COPY = accountId.account;
export const PROFILE_FORM_COPY = accountId.profileForm;
export const APPEARANCE_COPY = accountId.appearance;
/** Button labels for the three sizes, smallest first (X1 D2: 1 / 1,25 / 1,5). */
export const TEXT_SIZE_LABELS = accountId.textSizeLabels;
export const NOTIFICATIONS_COPY = accountId.notifications;
/** The Admin-only link card to the team's notification defaults (P9 §4 urut 4, M09). */
export const TEAM_SETTINGS_COPY = accountId.teamSettings;
export const SIGN_OUT_COPY = accountId.signOut;
export const ADVANCED_COPY = accountId.advanced;
export const DELETE_ACCOUNT_COPY = accountId.deleteAccount;
