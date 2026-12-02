/** Project routes (`/api/app/projects`): the list and one project's detail here, writes in `app-projects.write.ts`. */
import { Elysia, t } from 'elysia';
import { PROJECT_STATUSES } from '../pm/enums';
import { PAGE_LIMIT_DEFAULT } from '../pm/limits';
import { fail } from '../pm/respond';
import { toPrincipal } from '../project/membership.query';
import { getProjectDetail, listProjects, PROJECT_SORTS } from '../project/project.query';
import { decodeProjectCursor } from '../project/project-list.keyset';
import { projectStats } from '../project/project-stats.query';
import { IdParam, oneOf, PageQuery } from './app-common';
import { appContext } from './app-context';
import { projectWriteApi } from './app-projects.write';

const SEARCH_MAX_LENGTH = 100;

const ListQuery = t.Object({
  ...PageQuery.properties,
  scope: t.Optional(oneOf(['mine', 'all'])),
  status: t.Optional(oneOf(PROJECT_STATUSES)),
  q: t.Optional(t.String({ maxLength: SEARCH_MAX_LENGTH })),
  sort: t.Optional(oneOf(PROJECT_SORTS)),
  /** Keyset (H-I4): the previous page's `nextCursor`, read under the same `sort`; `page` is then ignored. */
  cursor: t.Optional(t.String({ minLength: 1 })),
  // Flags in the URL style the list filters use: present as `1`, absent otherwise (anything else is a 422).
  perhatian: t.Optional(t.Literal('1')),
  rencana: t.Optional(t.Literal('1')),
  // Leaves out Selesai and Dibatalkan; the Gantt view sends it when no status is chosen (H-I4).
  terbuka: t.Optional(t.Literal('1')),
});

const StatsQuery = t.Object({ scope: t.Optional(oneOf(['mine', 'all'])) });

export const projectsApi = new Elysia({ prefix: '/projects' })
  .use(appContext)
  /**
   * Projects the caller may see: `{ items, total, page, limit, nextCursor }`; a Member asking for `all`
   * gets `mine`. Pass `nextCursor` back as `cursor` for the next page; the old `page` still works.
   * `perhatian=1` keeps active projects that are at risk or late; `rencana=1` adds `plan` to each item;
   * `terbuka=1` leaves out Selesai and Dibatalkan.
   */
  .get(
    '/',
    async ({ actor, query, status, getLocale }) => {
      const limit = query.limit ?? PAGE_LIMIT_DEFAULT;
      const page = Math.floor(query.page ?? 1);
      const sort = query.sort ?? 'due';
      const after = query.cursor ? decodeProjectCursor(sort, query.cursor) : undefined;
      if (after === null) return fail(status, 'VALIDATION');
      const { items, total, nextCursor } = await listProjects(toPrincipal(actor), {
        scope: query.scope ?? 'mine',
        status: query.status,
        q: query.q?.trim() || undefined,
        sort,
        attention: query.perhatian === '1',
        withPlan: query.rencana === '1',
        openOnly: query.terbuka === '1',
        limit,
        // Capped so an absurd `page` stays a valid, empty page instead of a database error.
        offset: Math.min((page - 1) * limit, Number.MAX_SAFE_INTEGER),
        after,
        now: new Date(),
        locale: await getLocale(),
      });
      return { items, total, page, limit, nextCursor };
    },
    { query: ListQuery },
  )
  /** Headline counts for the list tiles `{ total, active, completed, attention }`, in the same scope rules. */
  .get(
    '/stats',
    ({ actor, query }) => projectStats(toPrincipal(actor), query.scope ?? 'mine', new Date()),
    { query: StatsQuery },
  )
  /** One project with `can{}`; a missing, trashed or hidden id all answer the same 404. */
  .get(
    '/:id',
    async ({ actor, params, status, getLocale }) => {
      const detail = await getProjectDetail(
        toPrincipal(actor),
        params.id,
        new Date(),
        undefined,
        undefined,
        await getLocale(),
      );
      return detail ?? fail(status, 'NOT_FOUND');
    },
    { params: IdParam },
  )
  .use(projectWriteApi);
