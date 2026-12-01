/** English copy for the leave UI; must mirror leave.id.ts key for key. */
import type { leaveId } from './leave.id';
import type { Messages } from './types';

export const leaveEn = {
  availabilityTitle: 'Availability',
  cardTitle: 'Leave',
  here: 'Not on leave. Colleagues see you as Available.',
  onLeaveBadge: 'On leave',
  onLeave: (until: string) => `On leave until ${until}.`,
  whereToApply: 'Leave requests are handled through HR or your manager, not in this app.',
  seenByTeam: 'Teammates see this status in the Team menu.',
} satisfies Messages<typeof leaveId>;
