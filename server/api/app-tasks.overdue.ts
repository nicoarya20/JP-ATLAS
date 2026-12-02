/**
 * The "Terlambat" card's own route (H-C10): `POST /tasks/:ref/overdue/help` is "Minta bantuan" —
 * a comment in the caller's name plus a card for the project's managers, answered as
 * `201 { comment, notified }`. The card's other two buttons use the routes that already exist
 * (`POST /tasks/:ref/complete`, `PATCH /tasks/:ref` + a comment for the reason).
 */
import { Elysia, t } from 'elysia';
import { fail } from '../pm/respond';
import { toPrincipal } from '../project/membership.query';
import { requestClock } from '../task/task.clock';
import { requestOverdueHelp } from '../task/task-overdue-help.service';
import { appContext } from './app-context';
import { Id } from './app-tasks.schema';

const Params = t.Object({ ref: Id });

/** Mounted inside `taskWorkflowApi` (its `/tasks` prefix): a per-task action next to complete/reopen, and `app.ts` stays within its line budget. */
export const taskOverdueApi = new Elysia()
  .use(appContext)
  /** Minta bantuan: comments for help and tells the managers; a done or canceled task answers 409. */
  .post(
    '/:ref/overdue/help',
    async ({ actor, params, status, getLocale }) => {
      const author = { principal: toPrincipal(actor), name: actor.user.name };
      const r = await requestOverdueHelp(author, params.ref, requestClock(), await getLocale());
      if (!r.ok) return fail(status, r.code, r.error ? { error: r.error } : {});
      return status(201, { comment: r.comment, notified: r.notified });
    },
    { params: Params },
  );
