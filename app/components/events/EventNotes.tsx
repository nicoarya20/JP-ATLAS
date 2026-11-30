/**
 * The Notulensi section of the event detail (H-D3a, backend E-05): the minutes with their badge
 * (Belum ada / Draf / Dikonfirmasi), and the box to write them for whoever the server's
 * `can.writeNote` allows. A cancelled meeting and final minutes are read-only. Photo, voice and AI
 * minutes are out of scope and have no control here (P6 non-scope: hidden, not greyed out).
 */
import { Group, Paper, Stack, Text, Title } from '@mantine/core';
import type { EventNoteStatus, EventNoteWritableStatus } from '@server/pm/enums';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';
import { FiCheckCircle, FiClock, FiEdit3, FiFileText } from 'react-icons/fi';
import { LabelBadge } from '~/components/pm/LabelBadge';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { notify } from '~/components/ui/notify';
import { type EventDetail, eventKeys } from '~/lib/events-api';
import { saveEventNote } from '~/lib/events-notes-api';
import type { PmLabel } from '~/lib/pm-labels';
import { useApiMutation } from '~/lib/use-api-mutation';
import { EventNoteEditor } from './EventNoteEditor';
import { NOTES_COPY as C } from './event-notes.copy';
import { canEditNote, initialNoteState, noteEditorReducer } from './event-notes.state';

const NOTE_BADGES: Record<EventNoteStatus | 'none', PmLabel> = {
  none: { label: C.badgeNone, icon: FiFileText, color: 'gray' },
  draft: { label: C.badgeDraft, icon: FiEdit3, color: 'warn' },
  waiting_confirm: { label: C.badgeWaiting, icon: FiClock, color: 'warn' },
  confirmed: { label: C.badgeConfirmed, icon: FiCheckCircle, color: 'ok' },
};

/** Belum ada / Draf / Dikonfirmasi, as icon and words. */
export function EventNoteBadge({ status }: { status: EventNoteStatus | null }) {
  return <LabelBadge spec={NOTE_BADGES[status ?? 'none']} />;
}

function ReadOnlyNote({ body, canceled }: { body: string; canceled: boolean }) {
  if (body.trim()) return <Text style={WRAP_PRE_ANYWHERE}>{body}</Text>;
  return <Text c="dimmed">{canceled ? C.emptyCanceled : C.empty}</Text>;
}

export function EventNotes({ event }: { event: EventDetail }) {
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(noteEditorReducer, event.note, initialNoteState);
  const [saving, setSaving] = useState<EventNoteWritableStatus | null>(null);
  // A refetch (after any event write, or another tab) brings a newer copy; follow it unless typing.
  // The reducer ignores a copy whose version it already holds, so a same-version refetch is a no-op.
  useEffect(() => dispatch({ type: 'server', note: event.note }), [event.note]);

  const save = useApiMutation({
    mutationFn: (status: EventNoteWritableStatus) =>
      saveEventNote(event.id, { body: state.text, status, baseUpdatedAt: state.base }),
    errorTitle: C.saveFailed,
    onSuccess: async (outcome) => {
      if (!outcome.ok) {
        dispatch({ type: 'conflict', conflict: outcome });
        return;
      }
      dispatch({ type: 'saved', note: outcome.note });
      notify.success(outcome.note.status === 'confirmed' ? C.confirmed : C.savedDraft);
      await queryClient.invalidateQueries({ queryKey: eventKeys.all });
    },
    // EVENT_CANCELED or a lost right: reload so the page shows what is true now.
    onError: () => void queryClient.invalidateQueries({ queryKey: eventKeys.all }),
  });
  const onSave = async (status: EventNoteWritableStatus) => {
    setSaving(status);
    await save.run(status);
    setSaving(null);
  };

  const editable = canEditNote(event, state.status);
  return (
    <Paper withBorder p={{ base: 'sm', md: 'md' }}>
      <Stack gap="xs">
        <Group gap="xs" wrap="wrap" justify="space-between">
          <Title order={3}>{C.title}</Title>
          <EventNoteBadge status={state.status} />
        </Group>
        {editable ? (
          <EventNoteEditor state={state} dispatch={dispatch} onSave={onSave} saving={saving} />
        ) : (
          <ReadOnlyNote body={state.saved} canceled={event.canceledAt !== null} />
        )}
      </Stack>
    </Paper>
  );
}
