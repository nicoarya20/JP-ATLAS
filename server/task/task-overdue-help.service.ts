/**
 * "Minta bantuan" on the "Terlambat" card (H-C10): writes a comment on the task in the caller's
 * name, through the normal comment path (`addComment`: same permission, same timeline row, same
 * news card for the followers), then puts a `task_help_requested` card in front of the project's
 * managers. Only an open task asks for help; a done or canceled one answers `WRONG_STATE`.
 */
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { project, task } from '../db/schema';
import { ACTIVE_STATUSES } from '../metrics/task.metrics';
import { emitHelpRequested } from '../notification/emit.overdue';
import type { TaskStatus } from '../pm/enums';
import type { PmCode } from '../pm/errors';
import { inTx } from '../pm/tx';
import type { TaskClock } from './task.dto';
import type { TaskAuthor } from './task.service';
import { loadTaskAccess } from './task-access.query';
import { addComment, type CommentView } from './task-comment.service';

/** The comment the button writes; plain text, like every comment (R12 R8). */
export const OVERDUE_HELP_COPY = {
  withDue: (due: string) =>
    `Saya butuh bantuan untuk tugas ini. Tenggatnya ${due} sudah lewat dan belum selesai.`,
  withoutDue: 'Saya butuh bantuan untuk tugas ini. Pekerjaannya belum selesai.',
} as const;

const LONG_DATE = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC', // a calendar date, not an instant: no zone may move it
});

/** "25 November 2026" for a stored `YYYY-MM-DD`. */
export const longDate = (iso: string) => LONG_DATE.format(new Date(`${iso}T00:00:00Z`));

export type HelpResult =
  | { ok: true; comment: CommentView; notified: number }
  | { ok: false; code: PmCode; error?: string };

const isOpen = (status: string) =>
  (ACTIVE_STATUSES as readonly TaskStatus[]).includes(status as TaskStatus);

/** Comments for help on `ref` and tells the managers; `notified` = managers holding the card. */
export async function requestOverdueHelp(
  author: TaskAuthor,
  ref: string,
  clock: TaskClock,
): Promise<HelpResult> {
  const access = await loadTaskAccess(author.principal, ref, db);
  if (!access) return { ok: false, code: 'NOT_FOUND' };
  if (!isOpen(access.subject.status)) return { ok: false, code: 'WRONG_STATE' };
  const [snap] = await db
    .select({
      id: task.id,
      number: task.number,
      title: task.title,
      dueDate: task.dueDate,
      projectId: task.projectId,
      projectName: project.name,
    })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .where(eq(task.id, access.subject.id));
  if (!snap) return { ok: false, code: 'NOT_FOUND' };
  const body = snap.dueDate
    ? OVERDUE_HELP_COPY.withDue(longDate(snap.dueDate))
    : OVERDUE_HELP_COPY.withoutDue;
  // The comment is the request itself; its permission check (`canComment`) is the one that counts.
  const comment = await addComment(author, snap.id, body, clock);
  if (!comment.ok) return comment;
  // A card that cannot be written never undoes the comment: `notify()` swallows its own failures.
  const notified = await inTx((tx) =>
    emitHelpRequested(tx, {
      by: author.principal.id,
      task: snap,
      today: clock.today,
      at: clock.now,
    }),
  );
  return { ok: true, comment: comment.comment, notified };
}
