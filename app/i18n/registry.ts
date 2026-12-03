/** Every namespace with both languages; the parity test walks this list, so a new namespace must be added here. */
import { accountEn } from './account.en';
import { accountId } from './account.id';
import { aiCompatEn } from './aiCompat.en';
import { aiCompatId } from './aiCompat.id';
import { aiSpeakersEn } from './aiSpeakers.en';
import { aiSpeakersId } from './aiSpeakers.id';
import { apiKeysEn } from './apiKeys.en';
import { apiKeysId } from './apiKeys.id';
import { assistantEn } from './assistant.en';
import { assistantId } from './assistant.id';
import { commonEn } from './common.en';
import { commonId } from './common.id';
import { errorsEn } from './errors.en';
import { errorsId } from './errors.id';
import { eventFormEn } from './eventForm.en';
import { eventFormId } from './eventForm.id';
import { eventMinutesEn } from './eventMinutes.en';
import { eventMinutesId } from './eventMinutes.id';
import { eventOutcomesEn } from './eventOutcomes.en';
import { eventOutcomesId } from './eventOutcomes.id';
import { eventRecordingLiveEn } from './eventRecordingLive.en';
import { eventRecordingLiveId } from './eventRecordingLive.id';
import { eventsEn } from './events.en';
import { eventsId } from './events.id';
import { homeEn } from './home.en';
import { homeId } from './home.id';
import { inboxEn } from './inbox.en';
import { inboxId } from './inbox.id';
import { leaveEn } from './leave.en';
import { leaveId } from './leave.id';
import { projectCreateEn } from './projectCreate.en';
import { projectCreateId } from './projectCreate.id';
import { projectMembersEn } from './projectMembers.en';
import { projectMembersId } from './projectMembers.id';
import { projectPartsEn } from './projectParts.en';
import { projectPartsId } from './projectParts.id';
import { projectPlanEn } from './projectPlan.en';
import { projectPlanId } from './projectPlan.id';
import { projectSummaryEn } from './projectSummary.en';
import { projectSummaryId } from './projectSummary.id';
import { projectsEn } from './projects.en';
import { projectsId } from './projects.id';
import { securityEn } from './security.en';
import { securityId } from './security.id';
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
import { teamEn } from './team.en';
import { teamId } from './team.id';
import { trashEn } from './trash.en';
import { trashId } from './trash.id';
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
  projects: { id: projectsId, en: projectsEn },
  projectParts: { id: projectPartsId, en: projectPartsEn },
  projectMembers: { id: projectMembersId, en: projectMembersEn },
  projectPlan: { id: projectPlanId, en: projectPlanEn },
  projectSummary: { id: projectSummaryId, en: projectSummaryEn },
  projectCreate: { id: projectCreateId, en: projectCreateEn },
  events: { id: eventsId, en: eventsEn },
  eventOutcomes: { id: eventOutcomesId, en: eventOutcomesEn },
  eventRecordingLive: { id: eventRecordingLiveId, en: eventRecordingLiveEn },
  eventForm: { id: eventFormId, en: eventFormEn },
  eventMinutes: { id: eventMinutesId, en: eventMinutesEn },
  team: { id: teamId, en: teamEn },
  trash: { id: trashId, en: trashEn },
  security: { id: securityId, en: securityEn },
  apiKeys: { id: apiKeysId, en: apiKeysEn },
  aiSpeakers: { id: aiSpeakersId, en: aiSpeakersEn },
  aiCompat: { id: aiCompatId, en: aiCompatEn },
} as const satisfies Record<string, Record<Locale, unknown>>;

export type NamespaceName = keyof typeof NAMESPACES;
export type NamespaceMessages<N extends NamespaceName> = Messages<(typeof NAMESPACES)[N]['id']>;
