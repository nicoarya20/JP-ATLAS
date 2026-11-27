/** Project write routes (`/api/app/projects`): create, edit, change status and hand over the Lead (S1-03). */
import { Elysia } from 'elysia';
import { getApiKeyIdentity } from '../api-keys/identity';
import { fail } from '../pm/respond';
import { toPrincipal } from '../project/membership.query';
import { getProjectDetail } from '../project/project.query';
import {
  createProject,
  setProjectLead,
  setProjectStatus,
  updateProject,
} from '../project/project.service';
import type { WriteResult } from '../project/project-write.rules';
import { IdParam } from './app-common';
import { appContext } from './app-context';
import { CreateBody, LeadBody, StatusBody, UpdateBody } from './app-projects.write.schema';

/**
 * PRJ-05: the due date is what the project promised, so an API key may edit the other details but
 * never sets it; "Perpanjang tenggat" and the status route are session only as well (`scopes.pm.ts`).
 */
const KEY_DUE_DATE = {
  error: 'Tenggat proyek hanya bisa diisi dari aplikasi, tidak lewat API key. Kirim tanpa dueDate.',
  code: 'KEY_DUE_DATE_DENIED',
} as const;

export const projectWriteApi = new Elysia()
  .use(appContext)
  .derive(({ actor, status }) => ({
    /** Answers a write with the fresh project detail, or its uniform error body. */
    async reply(result: WriteResult<{ id: string }>, created = false) {
      if (!result.ok) return fail(status, result.code, { error: result.error });
      const detail = await getProjectDetail(toPrincipal(actor), result.value.id, new Date());
      if (!detail) return fail(status, 'NOT_FOUND');
      return created ? status(201, detail) : detail;
    },
  }))
  /** Create a project (Project Manager and above); the caller and the Lead become managers. */
  .post(
    '/',
    async ({ actor, body, reply }) => reply(await createProject(toPrincipal(actor), body), true),
    {
      body: CreateBody,
    },
  )
  /**
   * Edit name, description, priority and dates (managers, Admin). A due date already set answers
   * 409 `DUE_DATE_LOCKED` (KB-3: it moves via "Perpanjang tenggat"); an API key may not send one.
   */
  .patch(
    '/:id',
    async ({ actor, body, params, reply, request, status }) => {
      if (body.dueDate !== undefined && getApiKeyIdentity(request)) {
        return status(403, KEY_DUE_DATE);
      }
      return reply(await updateProject(toPrincipal(actor), params.id, body));
    },
    { params: IdParam, body: UpdateBody },
  )
  /** Move the project to any of the five statuses; session only (PRJ-05: a key may not cancel). */
  .post(
    '/:id/status',
    async ({ actor, body, params, reply }) =>
      reply(await setProjectStatus(toPrincipal(actor), params.id, body.status)),
    { params: IdParam, body: StatusBody },
  )
  /** Make another manager the Lead ("Pengelola utama"); session only, never an API key. */
  .put(
    '/:id/lead',
    async ({ actor, body, params, reply }) =>
      reply(await setProjectLead(toPrincipal(actor), params.id, body.userId)),
    { params: IdParam, body: LeadBody },
  );
