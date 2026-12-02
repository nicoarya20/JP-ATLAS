/**
 * The Notulensi section of the event detail (H-D3a, backend E-05): the minutes with their badge
 * (Belum ada / Draf / Menunggu dikonfirmasi / Dikonfirmasi (N tugas), 05-events #10), the box to
 * write them for whoever the server's `can.writeNote` allows, and the ways into the notes steps
 * (photo → text, meeting outcomes). A cancelled meeting and final minutes are read-only. On a
 * project event the minutes close by confirming the outcomes, so "Tandai final" is not offered.
 * Voice minutes are out of scope and have no control here (hidden, not greyed out).
 */
import { Group, Paper, Stack, Text, Title } from '@mantine/core';
import type { EventNoteStatus, EventNoteWritableStatus } from '@server/pm/enums';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';
import { LabelBadge } from '~/components/pm/LabelBadge';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { notify } from '~/components/ui/notify';
import { useLocale, useT } from '~/i18n';
import { type EventDetail, eventKeys } from '~/lib/events-api';
import { saveEventNote } from '~/lib/events-notes-api';
import { useApiMutation } from '~/lib/use-api-mutation';
import { EventNoteEditor } from './EventNoteEditor';
import { EventNoteEntry } from './EventNoteEntry';
import { noteBadgeSpec } from './event-note-badge';
import { canEditNote, initialNoteState, noteEditorReducer } from './event-notes.state';

/** Belum ada / Draf / Menunggu dikonfirmasi / Dikonfirmasi (N tugas), as icon and words. */
export function EventNoteBadge({
  status,
  tasks,
}: {
  status: EventNoteStatus | null;
  tasks: number;
}) {
  const locale = useLocale();
  return <LabelBadge spec={noteBadgeSpec(status, tasks, undefined, locale)} />;
}

function ReadOnlyNote({ body, canceled }: { body: string; canceled: boolean }) {
  const C = useT('events').notes;
  if (body.trim()) return <Text style={WRAP_PRE_ANYWHERE}>{body}</Text>;
  return <Text c="dimmed">{canceled ? C.emptyCanceled : C.empty}</Text>;
}

type Props = {
  event: EventDetail;
  /** `can.confirm` of the outcomes, when they were loaded: "Periksa hasil" vs "Lihat hasil". */
  canConfirm?: boolean | null;
};

export function EventNotes({ event, canConfirm = null }: Props) {
  const C = useT('events').notes;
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
          <EventNoteBadge status={state.status} tasks={event.noteTasks} />
        </Group>
        {editable ? (
          <EventNoteEditor
            state={state}
            dispatch={dispatch}
            onSave={onSave}
            saving={saving}
            allowFinal={event.project === null}
            hint={event.project ? C.hintProject : C.hint}
          />
        ) : (
          <ReadOnlyNote body={state.saved} canceled={event.canceledAt !== null} />
        )}
        <EventNoteEntry
          event={event}
          status={state.status}
          hasText={state.saved.trim() !== ''}
          editable={editable}
          canConfirm={canConfirm}
        />
      </Stack>
    </Paper>
  );
}
