/**
 * Meeting outcome routes (`/api/app/events/:id/outcomes*`, 05-events #8 #18, screens ⑥ ⑦): read
 * the review screen, edit one outcome, confirm them into tasks. Extraction by AI lives in
 * `app-events.outcomes.extract.ts`. Mounted inside `eventsApi`, which supplies the `/events` prefix.
 */
import { Elysia } from 'elysia';
import { requestEventClock } from '../event/events.clock';
import { confirmOutcomes } from '../event/outcomes.confirm.service';
import { patchOutcome } from '../event/outcomes.edit.service';
import { getOutcomes } from '../event/outcomes.read';
import { fail } from '../pm/respond';
import { toPrincipal } from '../project/membership.query';
import { requestClock } from '../task/task.clock';
import { IdParam } from './app-common';
import { appContext } from './app-context';
import { ConfirmBody, OutcomeParams, PatchOutcomeBody } from './app-events.outcomes.schema';

export const eventOutcomesApi = new Elysia()
  .use(appContext)
  /** The review screen in one call: outcomes, minutes state, created tasks, assignees, `can`. */
  .get(
    '/:id/outcomes',
    async ({ actor, params, status }) => {
      const r = await getOutcomes(toPrincipal(actor), params.id, requestEventClock().today);
      return r.ok ? r.view : fail(status, r.code);
    },
    { params: IdParam },
  )
  /** "Ubah" / "Abaikan" / "Kembalikan" on one outcome: `{ item, revision }`. */
  .patch(
    '/:id/outcomes/:outcomeId',
    async ({ actor, body, params, status }) => {
      const r = await patchOutcome(
        toPrincipal(actor),
        { eventId: params.id, outcomeId: params.outcomeId, patch: body },
        requestEventClock().today,
      );
      return r.ok ? r.value : fail(status, r.code, r.error ? { error: r.error } : {});
    },
    { params: OutcomeParams, body: PatchOutcomeBody },
  )
  /**
   * "Buat N tugas": creates the draft tasks, all or nothing, and closes the minutes. A repeat
   * answers 200 with `replayed: true`; a stale `revision` answers 409 `OUTCOMES_CHANGED` with the
   * fresh `items`, `createdTasks` and `note`; a refused task answers 422 with its `outcomeId`.
   */
  .post(
    '/:id/outcomes/confirm',
    async ({ actor, body, params, status }) => {
      const author = { principal: toPrincipal(actor), name: actor.user.name };
      const r = await confirmOutcomes(
        author,
        { eventId: params.id, revision: body.revision },
        requestClock(),
      );
      if (r.ok) return r.value;
      const { ok: _ok, code, fresh, ...extra } = r;
      return fail(status, code, { ...extra, ...fresh });
    },
    { params: IdParam, body: ConfirmBody },
  );
