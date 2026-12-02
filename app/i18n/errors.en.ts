/** English copy for API failures; must mirror errors.id.ts key for key. */
import type { PmCode } from '@server/pm/errors';
import type { errorsId } from './errors.id';
import type { Messages } from './types';

const pm: Record<PmCode, string> = {
  VALIDATION: 'Some fields are not valid. Check the highlighted fields, then try again.',
  NOT_FOUND: 'This item was not found or you do not have access to it.',
  STATE_CONFLICT: 'Someone else has changed this task. Reload the page, then try again.',
  STALE_VERSION: 'Someone else changed this note. Copy your text, reload, then merge.',
  NOTE_CONFLICT:
    'Someone else just changed these minutes. Load the latest version, then merge your text.',
  EVENT_CANCELED: 'This event has been canceled, so its contents can no longer be changed.',
  LEAD_MUST_BE_MANAGER: 'The lead must have the Manager role in this project.',
  KIND_LIMIT: 'This project has reached its limit of active task types. Archive one first.',
  KIND_IN_USE: 'This type is already used by tasks. Archive it instead of deleting it.',
  NO_ELIGIBLE_REVIEWER: 'There is no reviewer to choose yet. Contact the project manager.',
  RATE_LIMITED: 'Too many changes in a short time. Wait a moment, then try again.',
  STORAGE_DISABLED: 'File storage is not enabled yet. Contact an admin.',
  ACCOUNT_PENDING: 'Your account has not been approved by an admin yet.',
  ACCOUNT_REJECTED: 'Your sign-up was not approved. Contact an admin if this is a mistake.',
  NOT_MANAGER: 'Only managers of this project can do this.',
  NOT_MEMBER: 'You are not a member of this project yet.',
  NOT_OWNER: 'Only the creator or the person in charge can do this.',
  NOT_ADMIN: 'Only admins can do this.',
  NOT_APP_ROLE: 'Your account role is not high enough to do this.',
  SELF_REVIEW: 'You cannot review your own work.',
  SELF_TARGET: 'This action cannot be done to your own account.',
  TARGET_PROTECTED: 'This account is protected and you cannot change it.',
  IMPERSONATING:
    'This action is disabled while you are impersonating another user. End the impersonation first.',
  WRONG_STATE: 'This action cannot be done in the current status.',
  LOCKED_BY_STATUS: 'This setting is locked while the task is in review, done, or canceled.',
  REVIEW_REQUIRED: 'This task needs a review first. Request a review before completing it.',
  LAST_MANAGER: 'A project must have at least one manager. Assign another manager first.',
  IS_LEAD: 'This person is still the lead. Assign another lead first.',
  PROJECT_IN_TRASH: 'The project is in Trash. Restore the project first.',
  NO_PROJECT: 'This item is not linked to a project yet.',
  REASON_REQUIRED: 'Write a reason so the team understands.',
  CANCEL_NOTE_REQUIRED: "Choosing 'Other' needs a short note.",
  ROLE_CANNOT_TRASH:
    'Only admins or Project Managers can delete a project. Ask one of them to do it.',
  EXPIRED: 'The restore period has passed, so this item can no longer be restored.',
  SORT_NOT_ALLOWED: 'This sort order is only for Managers and Admins.',
  LEAVE_OVERLAP:
    'These dates overlap with other leave already recorded for this person. Pick other dates or end that leave first.',
  ROLE_CANNOT_PURGE: 'Only admins can delete permanently. Ask an admin to do it.',
  NOT_IN_TRASH: 'This item is not in Trash. Reload the page, then try again.',
  OUTCOMES_CHANGED:
    'Someone else just changed these meeting outcomes. Reload the list, then review again.',
  PHOTO_UNREADABLE: 'The text in this photo cannot be read. Take a clearer photo, then try again.',
  PHOTO_LIMIT: 'This event has reached its limit of minutes photos. Delete one first.',
  RAW_DELETED:
    'The original photo was deleted after its retention period. The text read from it is still saved.',
  EVENT_NO_PROJECT: 'Link this event to a project first so its outcomes can become tasks.',
  DUE_DATE_LOCKED:
    "This project already has a due date. Change it through 'Extend deadline' so the change and its reason are recorded.",
};

export const errorsEn = {
  unauthorized: 'Your session has expired. Sign in again to continue.',
  forbidden: 'You do not have permission to do this. Contact the project manager if needed.',
  notFound: 'Item not found. It may have been deleted; reload the page.',
  conflict: 'This was changed by someone else. Reload the page, then try again.',
  tooManyRequests: 'Too many requests. Wait a moment, then try again.',
  network: 'Cannot reach the server. Check your internet connection, then try again.',
  generic: 'Something went wrong. Try again.',
  server: 'Something went wrong on the server. Try again',
  serverWithRef: (ref: string) =>
    `Something went wrong on the server. Try again; quote code ${ref} if you report it.`,
  serverPlain: 'Something went wrong on the server. Try again.',
  checkInput: (detail: string) => `Check your input: ${detail}`,
  statusStub: (status: number) => `Request failed (${status})`,
  rateLimitedWrites: (seconds: number) => `Too many changes. Try again in ${seconds} seconds.`,
  pm,
} satisfies Messages<typeof errorsId>;
