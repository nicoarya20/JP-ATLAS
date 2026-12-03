/**
 * When the meeting minutes may be exported as PDF, mirroring `getMinutes`
 * (`server/event/minutes.print.ts`): note status `confirmed`, which a project event reaches by
 * confirming the outcomes and an event without a project by "Tandai final" (it has no outcomes).
 */
import type { EventNoteStatus } from '@server/pm/enums';

/** The step still missing before the export: a key of `eventMinutes.exportBlocked`. */
export type MinutesExportBlock = 'confirmOutcomes' | 'waitingConfirm' | 'markFinal';

/**
 * Why the minutes cannot be exported yet, or null when they can. `mayConfirm` is whether this
 * viewer may confirm the outcomes of a project event; it decides between "do it" and "wait".
 */
export function minutesExportBlock(
  hasProject: boolean,
  status: EventNoteStatus | null,
  mayConfirm: boolean,
): MinutesExportBlock | null {
  if (status === 'confirmed') return null;
  if (!hasProject) return 'markFinal';
  return mayConfirm ? 'confirmOutcomes' : 'waitingConfirm';
}
