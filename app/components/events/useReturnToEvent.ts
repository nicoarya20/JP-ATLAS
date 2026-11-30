/** Hook for event sub-pages: go back to the detail by popping history when possible, else replace. */
import type { MouseEvent } from 'react';
import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { decideEventReturn, isPlainLeftClick } from '~/lib/event-return';
import { eventHref } from '~/lib/events-api';

/** Returns `goBack()` and a click handler for a `<Link to={eventHref(id)}>` that keeps new-tab clicks. */
export function useReturnToEvent(eventId: string) {
  const navigate = useNavigate();
  const { state } = useLocation();
  // The decision is made at call time so SSR and hydration markup match.
  const goBack = useCallback(
    (id: string = eventId) => {
      if (decideEventReturn(state, window.history.state) === 'pop') {
        void navigate(-1);
        return;
      }
      void navigate(eventHref(id), { replace: true });
    },
    [eventId, navigate, state],
  );
  const onLinkClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (!isPlainLeftClick(e)) return;
      e.preventDefault();
      goBack();
    },
    [goBack],
  );
  return { goBack, onLinkClick };
}
