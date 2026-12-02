/**
 * State and requests of step ⑤b: the editor (shared reducer with the event detail), "Simpan dan
 * keluar" (saves unsaved typing, then leaves for the event) and "Lanjut" (saves first when needed,
 * lets the AI sort the saved minutes, then opens step ⑥). An AI that is switched off turns into the
 * page's "Pemilah AI belum aktif" alert instead of a toast.
 */
import { MEETING_AI_CODES } from '@server/ai/meeting.limits';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { notify } from '~/components/ui/notify';
import { DEFAULT_LOCALE, type Locale, useLocale, useT } from '~/i18n';
import { type EventDetail, eventKeys } from '~/lib/events-api';
import { saveEventNote } from '~/lib/events-notes-api';
import {
  eventNotesHref,
  extractOutcomes,
  type OutcomesView,
  outcomeKeys,
} from '~/lib/events-outcomes-api';
import { ApiError, describeApiError } from '~/lib/http';
import { canEditNote, initialNoteState, isDirty, noteEditorReducer } from './event-notes.state';
import { aiCodeText, nextStep } from './event-outcomes.view';
import { useReturnToEvent } from './useReturnToEvent';

const AI_CODES: readonly string[] = Object.values(MEETING_AI_CODES);

/** The AI routes write their own actionable sentence, even for 429/502/503; keep it. */
export function aiErrorMessage(err: unknown, locale: Locale = DEFAULT_LOCALE): string {
  if (err instanceof ApiError && err.hasServerMessage && AI_CODES.includes(err.code)) {
    const seconds = Number(/\d+/.exec(err.message)?.[0] ?? 1);
    return aiCodeText(err.code, locale, seconds) ?? err.message;
  }
  return describeApiError(err);
}

type Saved = { ok: true; base: string | null } | { ok: false };
export type TextBusy = 'save' | 'next' | null;

type Input = { event: EventDetail; outcomes: OutcomesView | null; aiEnabled: boolean };

export function useNoteTextStep({ event, outcomes, aiEnabled }: Input) {
  const C = useT('eventOutcomes').outcomes;
  const locale = useLocale();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { state: navState } = useLocation();
  const { goBack } = useReturnToEvent(event.id);
  const [state, dispatch] = useReducer(noteEditorReducer, event.note, initialNoteState);
  const [busy, setBusy] = useState<TextBusy>(null);
  const [aiOn, setAiOn] = useState(aiEnabled);
  useEffect(() => dispatch({ type: 'server', note: event.note }), [event.note]);

  const editable = canEditNote(event, state.status);
  const dirty = isDirty(state);
  const next = nextStep({
    outcomes,
    aiEnabled: aiOn,
    dirty,
    empty: state.text.trim() === '',
    editable,
    locale,
  });

  /** Saves unsaved typing as a draft; a 409 opens the editor's conflict box and stops. */
  const saveIfDirty = async (): Promise<Saved> => {
    if (!dirty) return { ok: true, base: state.base };
    try {
      const out = await saveEventNote(event.id, {
        body: state.text,
        status: 'draft',
        baseUpdatedAt: state.base,
      });
      if (!out.ok) {
        dispatch({ type: 'conflict', conflict: out });
        return { ok: false };
      }
      dispatch({ type: 'saved', note: out.note });
      await queryClient.invalidateQueries({ queryKey: eventKeys.all });
      return { ok: true, base: out.note.updatedAt };
    } catch (err) {
      notify.error(C.saveFailed, describeApiError(err));
      return { ok: false };
    }
  };

  const saveAndExit = async () => {
    setBusy('save');
    const saved = await saveIfDirty();
    setBusy(null);
    if (!saved.ok) return;
    if (dirty) notify.success(C.saved);
    goBack();
  };

  const extract = async () => {
    const saved = await saveIfDirty();
    if (!saved.ok || !saved.base) return;
    try {
      const res = await extractOutcomes(event.id, saved.base);
      queryClient.setQueryData<OutcomesView>(outcomeKeys.detail(event.id), (old) =>
        old ? { ...old, items: res.items, note: res.note } : old,
      );
      // `can.confirm` follows the new state of the minutes: fetch it before opening step ⑥.
      await queryClient.invalidateQueries({ queryKey: outcomeKeys.detail(event.id) });
      void queryClient.invalidateQueries({
        queryKey: eventKeys.all,
        predicate: (q) => q.queryKey[1] !== 'outcomes',
      });
      navigate(eventNotesHref(event.id, 'tugas'), { replace: true, state: navState });
    } catch (err) {
      if (err instanceof ApiError && err.code === MEETING_AI_CODES.disabled) {
        setAiOn(false);
        return;
      }
      if (err instanceof ApiError && err.code === 'NOTE_CONFLICT') {
        notify.error(C.extractFailed, C.extractConflict);
        await queryClient.invalidateQueries({ queryKey: eventKeys.all });
        return;
      }
      notify.error(C.extractFailed, aiErrorMessage(err, locale));
    }
  };

  const onNext = async () => {
    if (next.kind === 'go') {
      navigate(eventNotesHref(event.id, 'tugas'), { replace: true, state: navState });
      return;
    }
    if (next.kind !== 'extract') return;
    setBusy('next');
    await extract();
    setBusy(null);
  };

  return { state, dispatch, busy, editable, dirty, next, aiOn, saveAndExit, onNext };
}
