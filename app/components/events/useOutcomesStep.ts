/**
 * Requests of step ⑥ (05-events #8 #18): Ubah, Abaikan (no dialog: it only hides a suggestion, and
 * the toast offers "Kembalikan"), Kembalikan, "Pilah ulang" when the text changed, and "Buat N
 * tugas". Each answer is written into the react-query cache so the cards redraw at once; a confirm
 * that lost the race (409) redraws from the fresh data it carries.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { notify } from '~/components/ui/notify';
import { useLocale, useT } from '~/i18n';
import { eventKeys } from '~/lib/events-api';
import {
  confirmOutcomes,
  extractOutcomes,
  type OutcomesView,
  type OutcomeView,
  outcomeKeys,
  type PatchOutcomeInput,
  patchOutcome,
} from '~/lib/events-outcomes-api';
import { describeApiError } from '~/lib/http';
import { codeMessage } from './event-outcomes.view';
import { aiErrorMessage } from './useNoteTextStep';
import { useReturnToEvent } from './useReturnToEvent';

/** The card whose task the server refused, and why. */
export type Refused = { outcomeId: string; message: string };

export function useOutcomesStep(eventId: string, view: OutcomesView) {
  const C = useT('eventOutcomes').outcomes;
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { goBack } = useReturnToEvent(eventId);
  const key = outcomeKeys.detail(eventId);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reextracting, setReextracting] = useState(false);
  const [refused, setRefused] = useState<Refused | null>(null);

  const write = (fn: (old: OutcomesView) => OutcomesView) =>
    queryClient.setQueryData<OutcomesView>(key, (old) => (old ? fn(old) : old));

  /** One PATCH; true when it landed. */
  const patch = async (item: OutcomeView, input: PatchOutcomeInput): Promise<boolean> => {
    setPendingId(item.id);
    try {
      const res = await patchOutcome(eventId, item.id, input);
      write((old) => ({
        ...old,
        items: old.items.map((it) => (it.id === res.item.id ? res.item : it)),
        note: { ...old.note, revision: res.revision },
      }));
      if (refused?.outcomeId === item.id) setRefused(null);
      return true;
    } catch (err) {
      notify.error(C.patchFailed, describeApiError(err));
      return false;
    } finally {
      setPendingId(null);
    }
  };

  const restore = async (item: OutcomeView) => {
    if (await patch(item, { status: 'draft' })) notify.success(C.restored);
  };

  const discard = async (item: OutcomeView) => {
    if (await patch(item, { status: 'discarded' })) {
      notify.undo(C.discarded(item.text), () => void restore(item), C.restore);
    }
  };

  const edit = async (item: OutcomeView, input: PatchOutcomeInput) => {
    const ok = await patch(item, input);
    if (ok) notify.success(C.savedItem);
    return ok;
  };

  const reextract = async () => {
    if (!view.note.updatedAt) return;
    setReextracting(true);
    try {
      const res = await extractOutcomes(eventId, view.note.updatedAt);
      write((old) => ({ ...old, items: res.items, note: res.note }));
      setRefused(null);
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (err) {
      notify.error(C.extractFailed, aiErrorMessage(err, locale));
      await queryClient.invalidateQueries({ queryKey: key });
    } finally {
      setReextracting(false);
    }
  };

  const confirm = async () => {
    setConfirming(true);
    try {
      const res = await confirmOutcomes(eventId, view.note.revision);
      if (res.ok) {
        notify.success(C.created(res.value.createdTasks.length));
        await queryClient.invalidateQueries({ queryKey: eventKeys.all });
        goBack();
        return;
      }
      if (res.kind === 'changed') {
        write((old) => ({ ...old, ...res.fresh }));
        notify.error(C.confirmFailed, C.changed);
        // The fresh body has no `can`/`assignees`; bring those up to date in the background.
        void queryClient.invalidateQueries({ queryKey: key });
        return;
      }
      setRefused({
        outcomeId: res.outcomeId,
        message: codeMessage(res.reason, locale) ?? res.message,
      });
      notify.error(C.confirmFailed, res.message || C.confirmFailed);
    } catch (err) {
      notify.error(C.confirmFailed, describeApiError(err));
    } finally {
      setConfirming(false);
    }
  };

  return {
    pendingId,
    confirming,
    reextracting,
    refused,
    discard,
    restore,
    edit,
    reextract,
    confirm,
  };
}
