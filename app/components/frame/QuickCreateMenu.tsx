/** "+ Tambah" in the desktop top bar: one place to start a task, an event or (when allowed) a project. */
import { Button, Menu } from '@mantine/core';
import type { IconType } from 'react-icons';
import { FiCalendar, FiCheckSquare, FiFolderPlus, FiPlus } from 'react-icons/fi';
import { Link } from 'react-router';
import { type NamespaceMessages, useT } from '~/i18n';
import { shellId } from '~/i18n/shell.id';

/** Indonesian labels, for tests; the menu reads them through `useT('shell').quickCreate`. */
export const QUICK_CREATE_COPY = shellId.quickCreate;

type Entry = { to: string; label: string; Icon: IconType };

/** Entries in menu order; the project entry follows the server's create policy, never a role check. */
export function quickCreateEntries(
  canCreateProject: boolean,
  copy: NamespaceMessages<'shell'>['quickCreate'] = QUICK_CREATE_COPY,
): Entry[] {
  return [
    { to: '/app/tasks/new', label: copy.task, Icon: FiCheckSquare },
    { to: '/app/events/new', label: copy.event, Icon: FiCalendar },
    ...(canCreateProject
      ? [{ to: '/app/projects/new', label: copy.project, Icon: FiFolderPlus }]
      : []),
  ];
}

export function QuickCreateMenu({ canCreateProject }: { canCreateProject: boolean }) {
  const COPY = useT('shell').quickCreate;
  return (
    <Menu position="bottom-end" withArrow width={200}>
      <Menu.Target>
        <Button leftSection={<FiPlus size="1.25em" aria-hidden />}>{COPY.button}</Button>
      </Menu.Target>
      <Menu.Dropdown>
        {quickCreateEntries(canCreateProject, COPY).map((e) => (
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
