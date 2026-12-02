import type { EventKind } from '@server/pm/enums';
import { FiAlertCircle, FiCalendar, FiCheckSquare, FiCoffee, FiUsers } from 'react-icons/fi';
import { LabelBadge } from '~/components/pm/LabelBadge';
import { useT } from '~/i18n';
import type { PmLabel } from '~/lib/pm-labels';

const kindBadges = (L: Record<EventKind, string>): Record<EventKind, PmLabel> => ({
  meeting: { label: L.meeting, icon: FiUsers, color: 'blue' },
  review: { label: L.review, icon: FiCheckSquare, color: 'grape' },
  important: { label: L.important, icon: FiAlertCircle, color: 'warn' },
  team: { label: L.team, icon: FiCoffee, color: 'ok' },
  other: { label: L.other, icon: FiCalendar, color: 'gray' },
});

/** The kind of an event as icon + words, never colour alone. */
export function EventKindBadge({ kind }: { kind: EventKind }) {
  const L = useT('events').format.kinds;
  return <LabelBadge spec={kindBadges(L)[kind]} />;
}
