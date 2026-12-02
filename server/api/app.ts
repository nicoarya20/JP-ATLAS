/**
 * Product API at /api/app/*: every route needs a signed-in user of any role (session or API key with
 * `app:*` scope); `appContext` answers 401/403 first and types `actor`; role limits are checked in
 * the handler. Mount-only (L-C shared file): feature routes live in `app-<module>.ts`.
 */
import { Elysia, t } from 'elysia';
import { assistantApi } from './app-assistant';
import { removeAvatar, uploadAvatar } from './app-avatar';
import { appContext } from './app-context';
import { eventsApi } from './app-events';
import { eventTrashApi } from './app-events.trash';
import { homeApi } from './app-home';
import { inboxApi } from './app-inbox';
import { profileApi } from './app-profile';
import { projectsApi } from './app-projects';
import { projectDraftApi } from './app-projects.draft';
import { projectMembersApi } from './app-projects.members';
import { projectScheduleApi } from './app-projects.schedule';
import { projectTemplatesApi } from './app-projects.templates';
import { projectTrashApi } from './app-projects.trash';
import { tasksApi } from './app-tasks';
import { taskDetailApi } from './app-tasks.detail';
import { taskWorkflowApi } from './app-tasks.workflow';
import { teamApi } from './app-team';
import { teamPickerApi } from './app-team.picker';
import { trashApi } from './app-trash';
import { whoamiApi } from './app-whoami';

export const appApi = new Elysia({ prefix: '/app' })
  // First on purpose: a parent's hooks only reach routes registered after them.
  .use(appContext)
  .use(whoamiApi)
  .use(profileApi)
  .use(homeApi)
  .use(inboxApi)
  .use(projectsApi)
  .use(projectDraftApi)
  .use(projectTemplatesApi)
  .use(projectMembersApi)
  .use(projectTrashApi)
  .use(projectScheduleApi)
  .use(teamPickerApi)
  .use(teamApi)
  .use(trashApi)
  .use(eventsApi)
  .use(eventTrashApi)
  .use(tasksApi)
  .use(taskWorkflowApi)
  .use(taskDetailApi)
  .use(assistantApi)
  /** Upload/replace the caller's profile photo (multipart field `file`, PNG/JPEG/WEBP/GIF ≤ 2 MB). */
  .post(
    '/avatar',
    async ({ actor, body, status, getLocale }) => {
      const r = await uploadAvatar(actor.user.id, actor.user.image, body.file, await getLocale());
      return r.ok ? { image: r.image } : status(r.status, { error: r.error, code: r.code });
    },
    { body: t.Object({ file: t.Optional(t.File()) }) },
  )
  /** Remove the caller's profile photo. */
  .delete('/avatar', async ({ actor, status, getLocale }) => {
    const r = await removeAvatar(actor.user.id, actor.user.image, await getLocale());
    return r.ok ? { image: r.image } : status(r.status, { error: r.error, code: r.code });
  });
