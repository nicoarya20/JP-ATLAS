import { Button } from '@mantine/core';
import { FiPlus } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import { NEW_EVENT_PATH } from '~/lib/events-api';

/** "Event baru" links to the form; it is absent (not disabled) when the server says the viewer may not create. */
export function CreateEventButton({ canCreate }: { canCreate: boolean }) {
  const EVENTS_COPY = useT('events').list;
  if (!canCreate) return null;
  return (
    <Button component={Link} to={NEW_EVENT_PATH} leftSection={<FiPlus size="1.25em" aria-hidden />}>
      {EVENTS_COPY.create}
    </Button>
  );
}
