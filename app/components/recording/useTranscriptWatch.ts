/**
 * Follows the transcripts of finished recordings whose notes page is not open: when one is ready
 * (or failed) a notice says so with "Open notes". The page itself inserts the text on mount.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { POLL_INTERVAL_MS, pollDecision } from '~/components/events/event-recordings.logic';
import type { PendingInsert } from '~/components/events/live-recording.session';
import { notify } from '~/components/ui/notify';
import { useT } from '~/i18n';
import { eventNotesHref } from '~/lib/events-outcomes-api';
import { fetchNoteRecording, recordingKeys } from '~/lib/events-recordings-api';
import { ApiError } from '~/lib/http';

const HTTP_NOT_FOUND = 404;

/** Polls each pending recording while the reader is elsewhere; `fallbackTitle` names an entry without a title. */
export function useTranscriptWatch(
  pending: Readonly<Record<string, PendingInsert>>,
  clearPending: (eventId: string) => void,
  fallbackTitle: string,
) {
  const L = useT('eventRecordingLive');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const told = useRef(new Set<string>());
  // Sources being asked about right now: a slow answer must not be asked again by the next tick.
  const asking = useRef(new Set<string>());
  const latest = useRef({ pending, pathname, L, clearPending, fallbackTitle });
  latest.current = { pending, pathname, L, clearPending, fallbackTitle };
  const watching = Object.keys(pending).length > 0;

  useEffect(() => {
    if (!watching) return;
    const tick = async () => {
      const {
        pending: all,
        pathname: here,
        L: C,
        clearPending: clear,
        fallbackTitle: fb,
      } = latest.current;
      for (const [eventId, entry] of Object.entries(all)) {
        if (told.current.has(entry.sourceId) || asking.current.has(entry.sourceId)) continue;
        if (here.startsWith(`/app/events/${eventId}/notes`)) continue;
        const title = entry.title ?? fb;
        const open = () => navigate(eventNotesHref(eventId));
        asking.current.add(entry.sourceId);
        try {
          const source = await fetchNoteRecording(eventId, entry.sourceId);
          const decision = pollDecision(source);
          if (decision === 'wait') continue;
          void queryClient.invalidateQueries({ queryKey: recordingKeys.list(eventId) });
          told.current.add(entry.sourceId);
          if (decision === 'done') {
            notify.action(C.ready(title), C.dock.openNotes, open);
          } else {
            clear(eventId);
            notify.action(C.readyFailed(title), C.dock.openNotes, open, 'danger');
          }
        } catch (err) {
          // Gone (deleted elsewhere): nothing to insert. Any other failure is a dropped connection; the next tick retries.
          if (err instanceof ApiError && err.status === HTTP_NOT_FOUND) clear(eventId);
        } finally {
          asking.current.delete(entry.sourceId);
        }
      }
    };
    const timer = setInterval(() => void tick(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [watching, navigate, queryClient]);
}
