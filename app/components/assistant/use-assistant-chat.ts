import type { AssistantLink } from '@server/assistant/assistant.dto';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getActiveLocale, NAMESPACES } from '~/i18n';
import { assistantKeys } from '~/lib/assistant-api';
import { AssistantRequestError, streamAssistantMessage } from '~/lib/assistant-stream';

export type ChatError = { message: string; code: string; resetAt?: string };

export type ChatState = {
  /** The text just sent and the answer being streamed, shown below the saved messages. */
  pendingUser: string | null;
  streamText: string;
  links: AssistantLink[];
  streaming: boolean;
  stopped: boolean;
  error: ChatError | null;
};

const IDLE: ChatState = {
  pendingUser: null,
  streamText: '',
  links: [],
  streaming: false,
  stopped: false,
  error: null,
};

/** Owns the streamed send/stop/retry cycle of one open conversation; components stay presentational. */
export function useAssistantChat(
  conversationId: string | null,
  onConversation: (id: string) => void,
) {
  const qc = useQueryClient();
  const [state, setState] = useState<ChatState>(IDLE);
  const abortRef = useRef<AbortController | null>(null);
  const lastTextRef = useRef('');
  const activeIdRef = useRef<string | null>(conversationId);
  activeIdRef.current = conversationId;

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setState(IDLE);
  }, []);

  // Switching conversation drops the leftovers of the previous stream.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when the selected conversation changes
  useEffect(() => {
    setState((s) => (s.streaming && s.pendingUser ? s : IDLE));
  }, [conversationId]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (text: string) => {
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      lastTextRef.current = text;
      let convId = activeIdRef.current;
      setState({ ...IDLE, pendingUser: text, streaming: true });
      try {
        for await (const ev of streamAssistantMessage(
          { conversationId: convId ?? undefined, text },
          ctrl.signal,
        )) {
          if (ev.event === 'meta') {
            convId = ev.data.conversationId;
            onConversation(convId);
          } else if (ev.event === 'delta') {
            setState((s) => ({ ...s, streamText: s.streamText + ev.data.text }));
          } else if (ev.event === 'links') {
            setState((s) => ({ ...s, links: ev.data }));
          } else if (ev.event === 'error') {
            setState((s) => ({ ...s, error: { message: ev.data.error, code: ev.data.code } }));
          }
        }
        if (ctrl.signal.aborted) setState((s) => ({ ...s, stopped: true }));
      } catch (e) {
        if (!ctrl.signal.aborted) {
          const err =
            e instanceof AssistantRequestError
              ? { message: e.message, code: e.code, resetAt: e.resetAt }
              : {
                  message: NAMESPACES.assistant[getActiveLocale()].connectionLost,
                  code: 'NETWORK',
                };
          setState((s) => ({ ...s, error: err }));
        }
      }
      const failed = await settle(qc, convId);
      setState((s) => ({
        ...s,
        streaming: false,
        ...(failed || s.error || s.stopped ? {} : IDLE),
      }));
    },
    [qc, onConversation],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);
  const retry = useCallback(() => send(lastTextRef.current), [send]);
  return { ...state, send, stop, retry, reset };
}

/** Refreshes status, list and messages after a stream ends; returns true when the refresh failed. */
async function settle(qc: ReturnType<typeof useQueryClient>, convId: string | null) {
  try {
    await Promise.all([
      qc.invalidateQueries({ queryKey: assistantKeys.status() }),
      qc.invalidateQueries({ queryKey: assistantKeys.conversations() }),
      convId ? qc.invalidateQueries({ queryKey: assistantKeys.messages(convId) }) : null,
    ]);
    return false;
  } catch {
    // Refresh failed (offline): keep the streamed text on screen so the answer is not lost.
    return true;
  }
}
