/** Every namespace with both languages; the parity test walks this list, so a new namespace must be added here. */
import { accountEn } from './account.en';
import { accountId } from './account.id';
import { leaveEn } from './leave.en';
import { leaveId } from './leave.id';
import { shellEn } from './shell.en';
import { shellId } from './shell.id';
import type { Locale, Messages } from './types';

export const NAMESPACES = {
  shell: { id: shellId, en: shellEn },
  account: { id: accountId, en: accountEn },
  leave: { id: leaveId, en: leaveEn },
} as const satisfies Record<string, Record<Locale, unknown>>;

export type NamespaceName = keyof typeof NAMESPACES;
export type NamespaceMessages<N extends NamespaceName> = Messages<(typeof NAMESPACES)[N]['id']>;
