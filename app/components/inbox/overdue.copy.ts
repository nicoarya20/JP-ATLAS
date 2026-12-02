/** Indonesian source of the "Terlambat" card's actions copy (H-C10) plus the limits of its reason field. */
import { inboxId } from '~/i18n/inbox.id';

export const OVERDUE_COPY = inboxId.overdue;

/** Shortest reason the dialog accepts, counted after trimming. */
export const RESCHEDULE_REASON_MIN = 3;
/** Longest reason; the comment limit on the server is far above it. */
export const RESCHEDULE_REASON_MAX = 500;
