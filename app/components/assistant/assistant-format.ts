import dayjs from 'dayjs';
import 'dayjs/locale/id';
import { ASSISTANT_LABELS } from './assistant-labels';

/** Formats a server-provided reset instant for the user, e.g. "2 Des 2026 00.00". */
export function formatResetAt(resetAt: string | undefined): string {
  if (!resetAt) return 'besok';
  const d = dayjs(resetAt);
  return d.isValid() ? d.locale('id').format('D MMM YYYY HH.mm') : 'besok';
}

/** Message shown when the daily limit is reached. */
export function quotaMessage(resetAt: string | undefined): string {
  return `${ASSISTANT_LABELS.quotaTitle}. Coba lagi setelah ${formatResetAt(resetAt)}.`;
}

/** Counter text of the daily usage, e.g. "3/30 pesan hari ini". */
export function usageText(used: number, limit: number): string {
  return `${used}/${limit} pesan hari ini`;
}
