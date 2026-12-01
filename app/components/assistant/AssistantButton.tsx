import { ActionIcon, Button } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { lazy, Suspense, useState } from 'react';
import { FiMessageCircle } from 'react-icons/fi';
import { useT } from '~/i18n';

const AssistantDrawer = lazy(() =>
  import('./AssistantDrawer').then((m) => ({ default: m.AssistantDrawer })),
);

/** Header button that opens the assistant drawer; the drawer is mounted at the first open and kept so a running answer survives closing. */
export function AssistantButton() {
  const L = useT('shell').assistant;
  const [opened, { open: show, close }] = useDisclosure(false);
  const [mounted, setMounted] = useState(false);
  const open = () => {
    setMounted(true);
    show();
  };
  return (
    <>
      <Button
        variant="light"
        visibleFrom="sm"
        leftSection={<FiMessageCircle size="1.25em" />}
        onClick={open}
      >
        {L.title}
      </Button>
      <ActionIcon variant="light" hiddenFrom="sm" aria-label={L.open} onClick={open}>
        <FiMessageCircle size="1.25em" />
      </ActionIcon>
      {mounted && (
        <Suspense fallback={null}>
          <AssistantDrawer opened={opened} onClose={close} />
        </Suspense>
      )}
    </>
  );
}
