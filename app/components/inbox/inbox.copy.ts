/** Indonesian source of the Inbox copy (the `inbox` dictionary); components read the language-aware one through `useT('inbox')`. */
import { inboxId } from '~/i18n/inbox.id';

export const INBOX_COPY = inboxId;
export const GROUP_HEADINGS = inboxId.groups;
export const BELL_COPY = inboxId.bell;
/** Largest number written out on the bell; more reads "99+". */
export const BELL_MAX = 99;
