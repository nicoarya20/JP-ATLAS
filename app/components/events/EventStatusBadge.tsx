import { FiCheckCircle, FiPlayCircle, FiXCircle } from 'react-icons/fi';
import { LabelBadge } from '~/components/pm/LabelBadge';
import { useT } from '~/i18n';
import type { EventStatus } from '~/lib/events-format';
import type { PmLabel } from '~/lib/pm-labels';

const statusBadges = (
  L: Record<Exclude<EventStatus, 'scheduled'>, string>,
): Record<Exclude<EventStatus, 'scheduled'>, PmLabel> => ({
  canceled: { label: L.canceled, icon: FiXCircle, color: 'danger' },
  ongoing: { label: L.ongoing, icon: FiPlayCircle, color: 'blue' },
  ended: { label: L.ended, icon: FiCheckCircle, color: 'gray' },
});

/** Dibatalkan / Berlangsung / Selesai; an event still to come shows no badge. */
export function EventStatusBadge({ status }: { status: EventStatus }) {
  const L = useT('events').format.statuses;
  return status === 'scheduled' ? null : <LabelBadge spec={statusBadges(L)[status]} />;
}
