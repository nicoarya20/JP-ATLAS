/**
 * The minutes box (H-D3a): a Mantine `Textarea`, "Simpan draf" and "Tandai final" (T2 dialog: a
 * final document can no longer be changed by anyone; not offered on project events). A 409 shows the newer version above the box
 * and never empties it; the reader chooses to load the newer text or keep their own.
 */
import { Alert, Button, Group, Stack, Text, Textarea } from '@mantine/core';
import { EVENT_NOTE_BODY_MAX } from '@server/event/events.dto';
import type { EventNoteWritableStatus } from '@server/pm/enums';
import type { Dispatch } from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { WRAP_PRE_ANYWHERE } from '~/components/pm/text-wrap';
import { confirmAction } from '~/components/ui/confirmAction';
import { useT } from '~/i18n';
import {
  conflictIsFinal,
  isDirty,
  type NoteConflict,
  type NoteEditorAction,
  type NoteEditorState,
} from './event-notes.state';

/** The newer text keeps its line breaks and scrolls inside the alert instead of pushing the box away. */
const LATEST_STYLE = { ...WRAP_PRE_ANYWHERE, overflowY: 'auto' } as const;

function ConflictAlert({
  conflict,
  onTakeLatest,
  onKeepMine,
}: {
  conflict: NoteConflict;
  onTakeLatest: () => void;
  onKeepMine: () => void;
}) {
  const C = useT('events').notes;
  const final = conflictIsFinal(conflict);
  const body = final ? C.conflictFinal : conflict.latest ? C.conflictBody : C.conflictGone;
  return (
    <Alert
      color="warn"
      icon={<FiAlertTriangle size="1.25em" aria-hidden />}
      title={C.conflictTitle}
    >
      <Stack gap="xs">
        <Text size="sm">{body}</Text>
        {conflict.latest && (
          <Stack gap={4}>
            <Text size="sm" fw={700}>
              {C.latestLabel}
            </Text>
            <Text size="sm" mah="12rem" style={LATEST_STYLE}>
              {conflict.latest.body}
            </Text>
          </Stack>
        )}
        <Group gap="xs" wrap="wrap">
          <Button variant="light" onClick={onTakeLatest}>
            {final ? C.takeFinal : C.takeLatest}
          </Button>
          {!final && (
            <Button variant="default" onClick={onKeepMine}>
              {C.keepMine}
            </Button>
          )}
        </Group>
      </Stack>
    </Alert>
  );
}

/** The line under the box: why "Tandai final" waits, unsaved typing, or the character count. */
function status(
  state: NoteEditorState,
  empty: boolean,
  C: ReturnType<typeof useT<'events'>>['notes'],
): string {
  if (empty) return C.confirmNeedsText;
  return isDirty(state) ? C.unsaved : C.counter(state.text.length, EVENT_NOTE_BODY_MAX);
}

type Props = {
  state: NoteEditorState;
  dispatch: Dispatch<NoteEditorAction>;
  /** Saves the box with this status; the parent owns the request and its toasts. */
  onSave: (status: EventNoteWritableStatus) => void;
  /** Which button's request is running, so only that one spins. */
  saving: EventNoteWritableStatus | null;
  /**
   * "Tandai final" is offered; false on a project event, whose minutes close by confirming the
   * meeting outcomes instead (the server refuses a manual final there).
   */
  allowFinal?: boolean;
  /** False when the page brings its own buttons (the notes steps): only the box is drawn. */
  withActions?: boolean;
  /** The line under the label; defaults to the draft-then-final hint. */
  hint?: string;
};

export function EventNoteEditor({
  state,
  dispatch,
  onSave,
  saving,
  allowFinal = true,
  withActions = true,
  hint: hintProp,
}: Props) {
  const C = useT('events').notes;
  const hint = hintProp ?? C.hint;
  const tooLong = state.text.length > EVENT_NOTE_BODY_MAX;
  const blocked = state.conflict !== null || tooLong || saving !== null;
  const empty = state.text.trim() === '';
  const confirmFinal = () =>
    confirmAction({
      title: C.confirmTitle,
      body: C.confirmBody,
      confirmLabel: C.confirmAction,
      onConfirm: () => onSave('confirmed'),
    });
  return (
    <Stack gap="sm">
      {state.conflict && (
        <ConflictAlert
          conflict={state.conflict}
          onTakeLatest={() => dispatch({ type: 'takeLatest' })}
          onKeepMine={() => dispatch({ type: 'keepMine' })}
        />
      )}
      <Textarea
        label={C.label}
        description={hint}
        placeholder={C.placeholder}
        value={state.text}
        onChange={(e) => dispatch({ type: 'type', text: e.currentTarget.value })}
        autosize
        minRows={6}
        maxRows={20}
        error={tooLong ? C.tooLong(EVENT_NOTE_BODY_MAX) : undefined}
      />
      <Group justify="space-between" gap="xs" wrap="wrap">
        <Text size="xs" c="dimmed" aria-live="polite">
          {status(state, empty && allowFinal, C)}
        </Text>
        {withActions && (
          <Group gap="xs" wrap="wrap">
            {allowFinal && (
              <Button
                variant="default"
                onClick={confirmFinal}
                loading={saving === 'confirmed'}
                disabled={blocked || empty}
              >
                {C.confirm}
              </Button>
            )}
            <Button
              onClick={() => onSave('draft')}
              loading={saving === 'draft'}
              disabled={blocked || !isDirty(state)}
            >
              {C.saveDraft}
            </Button>
          </Group>
        )}
      </Group>
    </Stack>
  );
}
