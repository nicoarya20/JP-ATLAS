/** English copy for the project Members tab and its modals; mirrors projectMembers.id.ts key for key. */
import type { projectMembersId } from './projectMembers.id';
import type { Messages } from './types';

const LEAD = 'Lead';

export const projectMembersEn = {
  members: {
    title: 'Project members',
    description: 'Who is part of this project and what their role is.',
    tableLabel: 'Project member list',
    colName: 'Name',
    colRole: 'Role',
    colActions: 'Actions',
    leadBadge: LEAD,
    you: '(You)',
    viewerHint: 'Can only view and comment',
    add: 'Add member',
    changeRole: 'Change role',
    remove: 'Remove',
    changeRoleOf: (name: string) => `Change ${name}'s role`,
    removeOf: (name: string) => `Remove ${name}`,
    emptyTitle: 'No members yet.',
    emptyBody: 'Add the people who work on this project.',
    loadFailed: 'Could not load the member list. Reload the page, then try again.',
  },

  block: {
    lastManager: 'A project needs at least one manager. Assign another manager first.',
    isLead: `This person is still the ${LEAD.toLowerCase()}. Change the ${LEAD.toLowerCase()} on the Edit project page first.`,
    self: 'You cannot remove yourself. Ask another manager to do it.',
  },

  release: {
    unknown: 'Their open tasks in this project will be unassigned from them.',
    some: (openTasks: number) =>
      `${openTasks} open ${openTasks === 1 ? 'task' : 'tasks'} will be unassigned from them.`,
  },

  roleModal: {
    title: (name: string) => `Change ${name}'s role`,
    label: 'New role',
    viewerReleases: 'Their open tasks in this project will be unassigned.',
    submit: 'Continue',
    cancel: 'Cancel',
  },

  addModal: {
    title: 'Add member',
    person: 'Person',
    personPlaceholder: 'Type a name',
    personRequired: 'Choose the person to add.',
    nothingFound: 'No one with that name.',
    searchFailed: 'Could not load the list of people. Try again in a moment.',
    role: 'Role',
    submit: 'Add to project',
    cancel: 'Cancel',
  },
} as const satisfies Messages<typeof projectMembersId>;
