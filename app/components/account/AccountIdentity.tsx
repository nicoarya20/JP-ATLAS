import type { MantineSize } from '@mantine/core';
import { Avatar, Box, Group, Menu, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { FiCheck } from 'react-icons/fi';

/** Native hover hint carrying the full identity, so a clipped name stays readable everywhere. */
export function identityTitle(name: string, email: string): string {
  return email && email !== name ? `${name}\n${email}` : name;
}

/**
 * Name over email, each cut to one line with an ellipsis. `minWidth: 0` lets this column shrink
 * inside a flex row instead of pushing past its parent (menu dropdown, top-bar chip). The full
 * value rides on `title`, not a Tooltip, because this column also sits inside `Menu.Target`.
 */
export function AccountIdentity({
  name,
  email,
  nameSize = 'sm',
  nameWeight,
  badge,
}: {
  name: string;
  email: string;
  nameSize?: MantineSize;
  nameWeight?: number;
  /** Chip next to the name (role); never shrinks. */
  badge?: ReactNode;
}) {
  return (
    <Box data-account-identity title={identityTitle(name, email)} style={{ flex: 1, minWidth: 0 }}>
      <Group gap={6} wrap="nowrap">
        <Text truncate size={nameSize} fw={nameWeight} style={{ minWidth: 0 }}>
          {name}
        </Text>
        {badge}
      </Group>
      {email && (
        <Text truncate size="xs" c="dimmed">
          {email}
        </Text>
      )}
    </Box>
  );
}

/** Size of the avatar beside each account row in the menu (Mantine scales it with the text size). */
const ROW_AVATAR_SIZE = 24;

/**
 * One signed-in account in the account menu. Mantine's item label is `flex: 1` with the default
 * `min-width: auto`, so a long name would widen it past the dropdown; `minWidth: 0` keeps it inside
 * and the sections (avatar, check) keep their size.
 */
export function AccountMenuItem({
  name,
  email,
  image,
  active,
  disabled,
  onClick,
}: {
  name: string;
  email: string;
  image: string | null;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Menu.Item
      disabled={disabled}
      styles={{ itemLabel: { minWidth: 0 }, itemSection: { flexShrink: 0 } }}
      leftSection={
        <Avatar
          src={image}
          radius="xl"
          size={ROW_AVATAR_SIZE}
          name={name}
          color="initials"
          imageProps={{ referrerPolicy: 'no-referrer' }}
        />
      }
      rightSection={active ? <FiCheck size="1.25em" /> : undefined}
      onClick={onClick}
    >
      <AccountIdentity name={name} email={email} />
    </Menu.Item>
  );
}
