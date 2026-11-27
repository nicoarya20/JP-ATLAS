/**
 * Project plan routes (`/api/app/projects/:id/...`, S5a-02): the plan read, phases (create, edit,
 * delete, reorder) and milestones (create, edit, delete, reach, unreach). Anyone who may view the
 * project reads; only its managers and Admin write (checked in the services). Mounted through
 * `app-projects.schedule.ts`. Lists are capped per project, so no paging.
 */
import { Elysia } from 'elysia';
import { fail } from '../pm/respond';
import { toPrincipal } from '../project/membership.query';
import {
  createMilestone,
  deleteMilestone,
  setMilestoneReached,
  updateMilestone,
} from '../project/project-milestone.service';
import {
  createPhase,
  deletePhase,
  reorderPhases,
  updatePhase,
} from '../project/project-phase.service';
import { getProjectPlan } from '../project/project-plan.query';
import { isPlanLimitCode, type PlanResult } from '../project/project-plan.write';
import { IdParam } from './app-common';
import { appContext } from './app-context';
import {
  CreateMilestoneBody,
  CreatePhaseBody,
  MilestoneParams,
  PhaseParams,
  ReorderBody,
  UpdateMilestoneBody,
  UpdatePhaseBody,
} from './app-projects.plan.schema';

export const projectPlanApi = new Elysia({ prefix: '/projects' })
  .use(appContext)
  .derive(({ status }) => ({
    /** Answers a plan write with its value, or the uniform error body (limits are 422 with their own code). */
    reply<T>(result: PlanResult<T>, created = false) {
      if (result.ok) return created ? status(201, result.value) : result.value;
      const { code, error } = result;
      if (isPlanLimitCode(code)) return status(422, { error: error ?? '', code });
      return fail(status, code, { error });
    },
  }))
  /** Phases (with task counts), milestones, the next unreached milestone and the running phase, in one call. */
  .get(
    '/:id/plan',
    async ({ actor, params, status }) =>
      (await getProjectPlan(toPrincipal(actor), params.id)) ?? fail(status, 'NOT_FOUND'),
    { params: IdParam },
  )
  /** Add a phase at the end of the list (managers, Admin); over the cap is a 422 `PHASE_LIMIT`. */
  .post(
    '/:id/phases',
    async ({ actor, body, params, reply }) =>
      reply(await createPhase(toPrincipal(actor), params.id, body), true),
    { params: IdParam, body: CreatePhaseBody },
  )
  /** Save a full new order: `ids` must be exactly this project's phases (422 otherwise). */
  .post(
    '/:id/phases/reorder',
    async ({ actor, body, params, reply }) =>
      reply(await reorderPhases(toPrincipal(actor), params.id, body.ids)),
    { params: IdParam, body: ReorderBody },
  )
  /** Edit name, description, dates or status of a phase. */
  .patch(
    '/:id/phases/:phaseId',
    async ({ actor, body, params, reply }) =>
      reply(await updatePhase(toPrincipal(actor), params.id, params.phaseId, body)),
    { params: PhaseParams, body: UpdatePhaseBody },
  )
  /** Delete a phase; its tasks stay without a phase. Answers `{ id, affectedTasks }`. */
  .delete(
    '/:id/phases/:phaseId',
    async ({ actor, params, reply }) =>
      reply(await deletePhase(toPrincipal(actor), params.id, params.phaseId)),
    { params: PhaseParams },
  )
  /** Add a milestone (managers, Admin); over the cap is a 422 `MILESTONE_LIMIT`. */
  .post(
    '/:id/milestones',
    async ({ actor, body, params, reply }) =>
      reply(await createMilestone(toPrincipal(actor), params.id, body), true),
    { params: IdParam, body: CreateMilestoneBody },
  )
  /** Edit title, description, due date or phase of a milestone. */
  .patch(
    '/:id/milestones/:mid',
    async ({ actor, body, params, reply }) =>
      reply(await updateMilestone(toPrincipal(actor), params.id, params.mid, body)),
    { params: MilestoneParams, body: UpdateMilestoneBody },
  )
  /** Delete a milestone. */
  .delete(
    '/:id/milestones/:mid',
    async ({ actor, params, reply }) =>
      reply(await deleteMilestone(toPrincipal(actor), params.id, params.mid)),
    { params: MilestoneParams },
  )
  /** Mark a milestone reached now (repeating it changes nothing). */
  .post(
    '/:id/milestones/:mid/reach',
    async ({ actor, params, reply }) =>
      reply(await setMilestoneReached(toPrincipal(actor), params.id, params.mid, true)),
    { params: MilestoneParams },
  )
  /** Take the reached mark back. */
  .post(
    '/:id/milestones/:mid/unreach',
    async ({ actor, params, reply }) =>
      reply(await setMilestoneReached(toPrincipal(actor), params.id, params.mid, false)),
    { params: MilestoneParams },
  );
