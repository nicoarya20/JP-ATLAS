/** Every namespace with both languages; the parity test walks this list, so a new namespace must be added here. */
import { accountEn } from './account.en';
import { accountId } from './account.id';
import { assistantEn } from './assistant.en';
import { assistantId } from './assistant.id';
import { commonEn } from './common.en';
import { commonId } from './common.id';
import { errorsEn } from './errors.en';
import { errorsId } from './errors.id';
import { homeEn } from './home.en';
import { homeId } from './home.id';
import { inboxEn } from './inbox.en';
import { inboxId } from './inbox.id';
import { leaveEn } from './leave.en';
import { leaveId } from './leave.id';
import { shellEn } from './shell.en';
import { shellId } from './shell.id';
import { taskBodyEn } from './taskBody.en';
import { taskBodyId } from './taskBody.id';
import { taskFormEn } from './taskForm.en';
import { taskFormId } from './taskForm.id';
import { tasksEn } from './tasks.en';
import { tasksId } from './tasks.id';
import { taskViewsEn } from './taskViews.en';
import { taskViewsId } from './taskViews.id';
import type { Locale, Messages } from './types';

export const NAMESPACES = {
  shell: { id: shellId, en: shellEn },
  account: { id: accountId, en: accountEn },
  leave: { id: leaveId, en: leaveEn },
  errors: { id: errorsId, en: errorsEn },
  common: { id: commonId, en: commonEn },
  assistant: { id: assistantId, en: assistantEn },
  home: { id: homeId, en: homeEn },
  inbox: { id: inboxId, en: inboxEn },
  tasks: { id: tasksId, en: tasksEn },
  taskBody: { id: taskBodyId, en: taskBodyEn },
  taskForm: { id: taskFormId, en: taskFormEn },
  taskViews: { id: taskViewsId, en: taskViewsEn },
} as const satisfies Record<string, Record<Locale, unknown>>;

export type NamespaceName = keyof typeof NAMESPACES;
export type NamespaceMessages<N extends NamespaceName> = Messages<(typeof NAMESPACES)[N]['id']>;
