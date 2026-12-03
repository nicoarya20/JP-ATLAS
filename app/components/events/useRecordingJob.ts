/**
 * The one recording being turned into text on this page: upload (with progress) or a finished live
 * session, then a poll of the recording every 3 s until it is done (speakers settled), failed or stalled. The poll stops on unmount; the
 * server keeps working, so a reader who left finds the recording in the list later.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Locale, NAMESPACES, useLocale } from '~/i18n';
import {
  fetchNoteRecording,
  type RecordingView,
  recordingKeys,
  retryNoteRecording,
  uploadNoteRecording,
} from '~/lib/events-recordings-api';
import { ApiError, describeApiError } from '~/lib/http';
import {
  isSeparating,
  POLL_INTERVAL_MS,
  pollDecision,
  recordingErrorMessage,
} from './event-recordings.logic';

export type RecordingJob =
  | { kind: 'idle' }
  | { kind: 'uploading'; percent: number }
  /** `separating`: the text is ready and the speakers are being told apart; still not inserted. */
  | { kind: 'processing'; id: string; separating?: boolean }
  | { kind: 'failed'; message: string; retryId: string | null };

const IDLE: RecordingJob = { kind: 'idle' };

/** Message and retry target for a failed or stalled recording. */
function failureOf(source: RecordingView, stalled: boolean, locale: Locale): RecordingJob {
  const C = NAMESPACES.eventOutcomes[locale].recordings;
  return {
    kind: 'failed',
    message: stalled ? C.stale : recordingErrorMessage(source.errorCode, locale),
    retryId: source.rawAvailable ? source.id : null,
  };
}

export function useRecordingJob(eventId: string, onDone: (source: RecordingView) => void) {
  const queryClient = useQueryClient();
  const locale = useLocale();
  const [job, setJob] = useState<RecordingJob>(IDLE);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const refreshList = useCallback(
    () => queryClient.invalidateQueries({ queryKey: recordingKeys.list(eventId) }),
    [queryClient, eventId],
  );

  const processingId = job.kind === 'processing' ? job.id : null;
  useEffect(() => {
    if (!processingId) return;
    let stopped = false;
    const tick = async () => {
      try {
        const source = await fetchNoteRecording(eventId, processingId);
        if (stopped) return;
        const decision = pollDecision(source);
        if (decision === 'wait') {
          if (isSeparating(source)) setJob({ kind: 'processing', id: source.id, separating: true });
          return;
        }
        stopped = true;
        clearInterval(timer);
        void refreshList();
        if (decision === 'done') {
          setJob(IDLE);
          doneRef.current(source);
        } else {
          setJob(failureOf(source, decision === 'stale', locale));
        }
      } catch {
        // A dropped connection or a slow answer: the next tick tries again; the server keeps working.
      }
    };
    const timer = setInterval(() => void tick(), POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [processingId, eventId, refreshList, locale]);

  const fail = (err: unknown) => {
    const known =
      err instanceof ApiError && (err.code === 'RAW_DELETED' || err.code === 'SPEAKERS_REQUIRED');
    setJob({
      kind: 'failed',
      message: known ? recordingErrorMessage(err.code, locale) : describeApiError(err),
      retryId: null,
    });
  };

  const upload = async (file: File) => {
    setJob({ kind: 'uploading', percent: 0 });
    try {
      const source = await uploadNoteRecording(eventId, file, (percent) =>
        setJob({ kind: 'uploading', percent }),
      );
      void refreshList();
      setJob({ kind: 'processing', id: source.id });
    } catch (err) {
      fail(err);
    }
  };

  const retry = async (sourceId: string) => {
    try {
      const source = await retryNoteRecording(eventId, sourceId);
      void refreshList();
      setJob({ kind: 'processing', id: source.id });
    } catch (err) {
      fail(err);
    }
  };

  /** Follows a recording started elsewhere (a finished live session) until its text is ready. */
  const track = useCallback((sourceId: string) => {
    setJob({ kind: 'processing', id: sourceId });
  }, []);

  return { job, upload, retry, track, dismiss: () => setJob(IDLE) };
}
