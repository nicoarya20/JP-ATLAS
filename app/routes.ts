import { index, layout, type RouteConfig, route } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('login', 'routes/login.tsx'),
  // Post-auth resolver: sends a logged-in user to their role's home.
  route('go', 'routes/go.tsx'),
  // Signed-in but banned users land here (see server/guard.ts).
  route('banned', 'routes/banned.tsx'),
  // Signed-in accounts awaiting approval or rejected land here (see server/guard.ts).
  route('waiting', 'routes/waiting.tsx'),
  // Print page of the meeting minutes: guards itself, rendered without the app shell.
  route('app/events/:id/minutes/print', 'routes/print/event-minutes.tsx'),
  // Strict per-role areas. Each layout guards its role; children inherit it.
  // Product area (any signed-in role). New product pages go here, not under /dev or /dashboard.
  layout('routes/app/layout.tsx', [
    route('app', 'routes/app/home.tsx'),
    route('app/inbox', 'routes/app/inbox.tsx'),
    route('app/projects', 'routes/app/projects.tsx'),
    // Static `new` is listed before `:projectId` so it is never read as an id.
    route('app/projects/new', 'routes/app/project-new.tsx'),
    // Each tab guards itself: a layout guard does not protect its children's parallel loaders.
    route('app/projects/:projectId', 'routes/app/project/layout.tsx', [
      index('routes/app/project/summary.tsx'),
      route('tasks', 'routes/app/project/tasks.tsx'),
      route('phases', 'routes/app/project/phases.tsx'),
      route('members', 'routes/app/project/members.tsx'),
      route('activity', 'routes/app/project/activity.tsx'),
      route('settings', 'routes/app/project/settings.tsx'),
    ]),
    route('app/tasks', 'routes/app/tasks.tsx'),
    route('app/tasks/new', 'routes/app/task-new.tsx'),
    route('app/tasks/:number', 'routes/app/task-detail.tsx'),
    route('app/tasks/:number/edit', 'routes/app/task-edit.tsx'),
    route('app/events/new', 'routes/app/event-new.tsx'),
    route('app/events', 'routes/app/events.tsx'),
    route('app/events/:id', 'routes/app/event-detail.tsx'),
    route('app/events/:id/edit', 'routes/app/event-edit.tsx'),
    route('app/events/:id/notes', 'routes/app/event-notes.tsx'),
    route('app/team', 'routes/app/team.tsx'),
    route('app/team/:userId', 'routes/app/team-detail.tsx'),
    route('app/trash', 'routes/app/trash.tsx'),
    route('app/settings', 'routes/app/settings.tsx'),
    route('app/settings/profile', 'routes/app/settings-profile.tsx'),
    route('profile', 'routes/app/profile.tsx'),
  ]),
  layout('routes/admin/layout.tsx', [
    // Listed in sidebar order (NAV in routes/admin/layout.tsx).
    route('dashboard', 'routes/admin/dashboard.tsx'),
    route('dashboard/users', 'routes/admin/users.tsx'),
    route('dashboard/projects', 'routes/admin/projects.tsx'),
    route('dashboard/activity', 'routes/admin/activity.tsx'),
    route('dashboard/permissions', 'routes/admin/permissions.tsx'),
    route('dashboard/export', 'routes/admin/export.tsx'),
    route('dashboard/settings', 'routes/admin/settings.tsx'),
  ]),
  layout('routes/super/layout.tsx', [
    route('dev', 'routes/super/overview.tsx'),
    route('dev/users', 'routes/super/users.tsx'),
    route('dev/sessions', 'routes/super/sessions.tsx'),
    route('dev/posts', 'routes/super/posts.tsx'),
    route('dev/api-keys', 'routes/super/api-keys.tsx'),
    route('dev/db-schema', 'routes/super/db-schema.tsx'),
    route('dev/openapi', 'routes/super/openapi.tsx'),
    route('dev/visits', 'routes/super/visits.tsx'),
    route('dev/login-logs', 'routes/super/login-logs.tsx'),
    route('dev/rate-limit-logs', 'routes/super/rate-limit-logs.tsx'),
    route('dev/settings', 'routes/super/settings.tsx'),
    route('dev/tools', 'routes/super/tools.tsx'),
    route('dev/ai', 'routes/super/ai.tsx'),
    route('dev/ai-usage', 'routes/super/ai-usage.tsx'),
    route('dev/file-health', 'routes/super/file-health.tsx'),
    route('dev/server-logs', 'routes/super/server-logs.tsx'),
    route('dev/audit', 'routes/super/audit.tsx'),
    route('dev/changelog', 'routes/super/changelog.tsx'),
  ]),
] satisfies RouteConfig;
