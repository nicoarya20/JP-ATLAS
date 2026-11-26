/** "+ Tambah" in the desktop top bar: one place to start a task, an event or (when allowed) a project. */
import { Button, Menu } from '@mantine/core';
import type { IconType } from 'react-icons';
import { FiCalendar, FiCheckSquare, FiFolderPlus, FiPlus } from 'react-icons/fi';
import { Link } from 'react-router';

export const QUICK_CREATE_COPY = {
  button: 'Tambah',
  task: 'Tugas baru',
  event: 'Event baru',
  project: 'Proyek baru',
} as const;

type Entry = { to: string; label: string; Icon: IconType };

/** Entries in menu order; the project entry follows the server's create policy, never a role check. */
export function quickCreateEntries(canCreateProject: boolean): Entry[] {
  return [
    { to: '/app/tasks/new', label: QUICK_CREATE_COPY.task, Icon: FiCheckSquare },
    { to: '/app/events/new', label: QUICK_CREATE_COPY.event, Icon: FiCalendar },
    ...(canCreateProject
      ? [{ to: '/app/projects/new', label: QUICK_CREATE_COPY.project, Icon: FiFolderPlus }]
      : []),
  ];
}

export function QuickCreateMenu({ canCreateProject }: { canCreateProject: boolean }) {
  return (
    <Menu position="bottom-end" withArrow width={200}>
      <Menu.Target>
        <Button leftSection={<FiPlus size="1.25em" aria-hidden />}>
          {QUICK_CREATE_COPY.button}
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        {quickCreateEntries(canCreateProject).map((e) => (
          <Menu.Item
            key={e.to}
            component={Link}
            to={e.to}
            leftSection={<e.Icon size="1.25em" aria-hidden />}
          >
            {e.label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
