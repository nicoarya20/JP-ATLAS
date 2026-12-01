/**
 * API-key deny list (D10): destructive or identity-changing calls stay session-only. Mostly PM
 * routes under `/api/app`, plus the admin routes that change what the app says about a person.
 */

type Deny = { id: string; method: string | '*'; path: RegExp };

// The id segment is matched loosely (`.*`) so odd slashes in it can never fall through to `app:write`.
export const PM_KEY_DENY: readonly Deny[] = [
  { id: 'DELETE projects/*', method: 'DELETE', path: /^\/api\/app\/projects\/.+/i },
  { id: '* projects/*/members*', method: '*', path: /^\/api\/app\/projects\/.*\/members/i },
  // Handing over the Lead changes who runs the project: an escalation, so session only (S1-03).
  { id: 'PUT projects/*/lead', method: 'PUT', path: /^\/api\/app\/projects\/.*\/lead(?:\/.*)?$/i },
  { id: 'PATCH profile', method: 'PATCH', path: /^\/api\/app\/profile(?:\/.*)?$/i },
  // Which cards reach the user is a personal choice, like the profile: a leaked key must not mute them.
  {
    id: 'PUT profile/notifications',
    method: 'PUT',
    path: /^\/api\/app\/profile\/notifications(?:\/.*)?$/i,
  },
  // What blocks deleting your own account is for the signed-in person only; a key has no reason to ask.
  {
    id: 'GET profile/delete-check',
    method: 'GET',
    path: /^\/api\/app\/profile\/delete-check(?:\/.*)?$/i,
  },
  { id: '* avatar', method: '*', path: /^\/api\/app\/avatar(?:\/.*)?$/i },
  // Restoring undoes a delete and brings data back for everyone: as sensitive as the delete (S1-05).
  { id: 'POST trash/*', method: 'POST', path: /^\/api\/app\/trash\/.+/i },
  // Permanent delete is irreversible and Admin-only even in a session (S6, P8 §5): never by key.
  { id: 'DELETE trash/*', method: 'DELETE', path: /^\/api\/app\/trash\/.+/i },
  // Sending a task to the Trash stays session-only too (user decision in
  // `tahapan-proyek/05-implementasi/JADWAL-S3-S8.md` §5 no. 4, answering P8 Q2). Loose on purpose:
  // every delete below a task (the step and comment rules above) is session-only as well.
  { id: 'DELETE tasks/:id', method: 'DELETE', path: /^\/api\/app\/tasks\/.+/i },
  // Removing a checklist step or a comment is a hard delete (S2-06): keys may add and edit, not remove.
  {
    id: 'DELETE tasks/*/checklist/*',
    method: 'DELETE',
    path: /^\/api\/app\/tasks\/.*\/checklist(?:\/.*)?$/i,
  },
  {
    id: 'DELETE tasks/*/comments/*',
    method: 'DELETE',
    path: /^\/api\/app\/tasks\/.*\/comments(?:\/.*)?$/i,
  },
  // S7 E-06 (Q-E4). Inviting or removing a guest changes who is told about a meeting and who may
  // write its minutes, so it is the event's membership: session only, like a project's members.
  { id: '* events/*/participants*', method: '*', path: /^\/api\/app\/events\/.*\/participants/i },
  // Cancelling tells every guest the meeting is off and they cannot undo it themselves.
  {
    id: 'POST events/*/cancel',
    method: 'POST',
    path: /^\/api\/app\/events\/.*\/cancel(?:\/.*)?$/i,
  },
  // Confirming meeting outcomes creates tasks and tells assignees; tasks come only from a human click (design decision #8).
  {
    id: 'POST events/*/outcomes/confirm',
    method: 'POST',
    path: /^\/api\/app\/events\/.*\/outcomes\/confirm\/?$/i,
  },
  // Every delete under /events: sending an event to the Trash (E-07) and removing a guest. Restore sits under
  // `POST trash/*` above, so both halves of the Urungkan flow stay session only.
  { id: 'DELETE events/*', method: 'DELETE', path: /^\/api\/app\/events\/.+/i },
  // S5a-04. Deleting a phase or milestone and clearing the manual condition are already session only
  // through `DELETE projects/*`; the two writes below are not deletes, so they get their own rules.
  // A manual condition overrides what the numbers say and is what the client is told: a judgment call
  // of the manager, never of a leaked key.
  {
    id: 'POST projects/*/condition-override',
    method: 'POST',
    path: /^\/api\/app\/projects\/.*\/condition-override(?:\/.*)?$/i,
  },
  // Moving the due date changes what was promised to the client. A key may read the history and edit
  // phases, but it does not commit the project to a new date: conservative default, session only.
  {
    id: 'POST projects/*/extend-deadline',
    method: 'POST',
    path: /^\/api\/app\/projects\/.*\/extend-deadline(?:\/.*)?$/i,
  },
  // PRJ-05 (27 Nov 2026, with KB-3): a status change can cancel or close the project for everyone,
  // which a leaked key must not do. The due date in PATCH is refused to keys in the handler.
  {
    id: 'POST projects/*/status',
    method: 'POST',
    path: /^\/api\/app\/projects\/.*\/status(?:\/.*)?$/i,
  },
  // Leave had three entries here until P14 CU-02 took the /api/app/leave routes away with the
  // approval flow. What replaced them is an admin route, and recording somebody else's
  // availability is as privileged as changing their role (P14 §6): every method, session only.
  {
    id: '* admin users/*/leave',
    method: '*',
    path: /^\/api\/admin\/users\/.*\/leave(?:\/.*)?$/i,
  },
  // A recording carries a personal statement (everyone agreed to be recorded) and every minute of
  // speech-to-text costs money: upload, read, retry and delete are session only, every method.
  {
    id: '* events/*/note/recordings*',
    method: '*',
    path: /^\/api\/app\/events\/.*\/note\/recordings(?:\/.*)?$/i,
  },
  // The assistant (D2) answers from the caller's own data and spends the AI quota: session only, every method.
  { id: '* assistant*', method: '*', path: /^\/api\/app\/assistant(?:\/.*)?$/i },
  // Handing a project to another Pengelola from the Admin console (P11 AD-13) changes who runs it:
  // an escalation, session only, like the product's own Lead handover above.
  {
    id: 'PUT admin projects/*/manager',
    method: 'PUT',
    path: /^\/api\/admin\/projects\/.*\/manager(?:\/.*)?$/i,
  },
];

/** Plugin file in server/api that owns each pattern; the sweep test skips a pattern while its owner is a stub. */
export const PM_DENY_OWNER: Readonly<Record<string, string>> = {
  'DELETE projects/*': 'app-projects.trash.ts', // S1-02 filled app-projects.ts with read routes only; DELETE lands in the trash plugin (S1-05)
  '* projects/*/members*': 'app-projects.members.ts',
  'PUT projects/*/lead': 'app-projects.write.ts',
  'POST projects/*/status': 'app-projects.write.ts',
  'PATCH profile': 'app-profile.ts',
  'PUT profile/notifications': 'app-profile.notifications.ts',
  'GET profile/delete-check': 'app-profile.delete-check.ts',
  '* avatar': 'app.ts', // avatar routes are legacy and still live in app.ts
  'POST trash/*': 'app-trash.ts',
  'DELETE trash/*': 'app-trash.ts',
  'DELETE tasks/:id': 'app-tasks.delete.ts',
  'DELETE tasks/*/checklist/*': 'app-tasks.detail.ts',
  'DELETE tasks/*/comments/*': 'app-tasks.detail.ts',
  '* events/*/participants*': 'app-events.write.ts',
  'POST events/*/cancel': 'app-events.write.ts',
  'POST events/*/outcomes/confirm': 'app-events.outcomes.ts',
  'DELETE events/*': 'app-events.write.ts', // guest removal; `DELETE /events/:id` (E-07) is in app-events.trash.ts
  'POST projects/*/condition-override': 'app-projects.deadline.ts',
  'POST projects/*/extend-deadline': 'app-projects.deadline.ts',
  '* admin users/*/leave': 'admin-leave.ts',
  'PUT admin projects/*/manager': 'admin-projects.manager.ts',
  '* events/*/note/recordings*': 'app-events.recordings.ts',
  '* assistant*': 'app-assistant.ts',
};

/**
 * Deny ids whose route is not registered yet: the denial is in place first (Z-01) and the route
 * lands later in the same slice, so the sweep that asserts "this pattern matches a real route"
 * reports them as skipped instead of failing.
 *
 * Empty since Z-04 registered `DELETE /api/app/trash/:kind/:id`, which was the last entry
 * (`DELETE trash/*`). Keep it empty: a new deny pattern should land with its route, and the Z-08
 * gate fails if this list is not empty.
 */
export const PM_DENY_PENDING: readonly string[] = [];

/** True when an API key may not call this route, whatever scopes it holds. */
export function isPmKeyDenied(method: string, pathname: string): boolean {
  const m = method.toUpperCase();
  return PM_KEY_DENY.some((d) => (d.method === '*' || d.method === m) && d.path.test(pathname));
}
