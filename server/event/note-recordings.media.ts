/**
 * Playback and speaker names of a meeting recording. The audio is served by us with HTTP Range
 * (`S3File.slice`), never through a presigned URL and never `new Response(s3file)`.
 */
import { canViewEvent, canWriteNote } from '../access/event.policy';
import type { Principal } from '../access/types';
import { storage } from '../storage';
import { refuse } from './events.validate';
import {
  type RecordingSpeakerDetail,
  type RecordingView,
  toRecordingView,
} from './note-recordings.dto';
import { parseRange } from './note-recordings.range';
import { forView, ok, pmFail, type Result, raw, subject } from './note-sources.access';
import * as repo from './note-sources.repo';
import { SPEAKER_NAME_MAX } from './note-speakers.format';
import { setSpeakerNames } from './note-speakers.repo';

const MESSAGES = {
  names: 'Nama pembicara harus berupa teks.',
  tooLong: `Nama pembicara maksimal ${SPEAKER_NAME_MAX} karakter.`,
  unknown: 'Nomor pembicara tidak dikenal untuk rekaman ini.',
  notDone: 'Pemisahan pembicara belum selesai, jadi nama belum bisa diubah.',
  range: 'Bagian rekaman yang diminta di luar ukuran file.',
} as const;

export type AudioStream = {
  /** 200 for the whole file, 206 for one range. */
  http: 200 | 206;
  mime: string;
  /** Bytes in this response. */
  length: number;
  /** `bytes a-b/size` for a 206. */
  contentRange: string | null;
  stream: ReadableStream;
};

/** The stored audio of a recording, or one range of it; 404 when no file, 416 when the range is out. */
export async function openRecordingAudio(
  p: Principal,
  eventId: string,
  sourceId: string,
  rangeHeader: string | null,
): Promise<Result<AudioStream>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId, 'audio');
  if (!src?.storageKey || src.status === 'recording') return pmFail('NOT_FOUND');
  const obj = storage().file(src.storageKey);
  if (!(await obj.exists())) return pmFail('NOT_FOUND');

  const size = src.byteSize;
  const range = parseRange(rangeHeader, size);
  if (range.kind === 'unsatisfiable') {
    const f = raw(416, 'RANGE_NOT_SATISFIABLE', MESSAGES.range);
    return { ...f, headers: { 'Content-Range': `bytes */${size}` } };
  }
  if (range.kind === 'full') {
    return ok({
      http: 200,
      mime: src.mime,
      length: size,
      contentRange: null,
      stream: obj.stream(),
    });
  }
  return ok({
    http: 206,
    mime: src.mime,
    length: range.end - range.start + 1,
    contentRange: `bytes ${range.start}-${range.end}/${size}`,
    stream: obj.slice(range.start, range.end + 1).stream(),
  });
}

/** The utterances and names of one separated recording; same access as reading recordings. */
export async function getSpeakers(
  p: Principal,
  eventId: string,
  sourceId: string,
): Promise<Result<{ speakers: RecordingSpeakerDetail }>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId, 'audio');
  if (!src) return pmFail('NOT_FOUND');
  if (src.status !== 'done' || src.speakersStatus !== 'done' || src.speakerCount === null) {
    return pmFail('WRONG_STATE', MESSAGES.notDone);
  }
  const speakers = {
    utterances: src.utterances ?? [],
    names: src.speakerNames,
    count: src.speakerCount,
  };
  return ok({ speakers });
}

/** Trims every name; null when one is not a string or too long. Empty names stay (they remove). */
function cleanNames(input: unknown): Record<string, string> | 'type' | 'long' {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return 'type';
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof v !== 'string') return 'type';
    const name = v.trim();
    if (name.length > SPEAKER_NAME_MAX) return 'long';
    out[k] = name;
  }
  return out;
}

/**
 * Names the speakers of a separated recording (keys "1".."count"; an empty name removes it). Allowed
 * for the uploader and for whoever may edit the event's notes.
 */
export async function renameSpeakers(
  p: Principal,
  eventId: string,
  sourceId: string,
  names: unknown,
): Promise<Result<{ source: RecordingView }>> {
  const access = await forView(p, eventId);
  if (!access.ok) return access;
  const src = await repo.getSource(eventId, sourceId, 'audio');
  if (!src) return pmFail('NOT_FOUND');
  if (src.uploadedBy !== p.id) {
    const d = canWriteNote(p, subject(access.value), access.value.membership);
    if (!d.ok) return pmFail(refuse(d.code).code);
  } else if (!canViewEvent(p, subject(access.value), access.value.membership).ok) {
    return pmFail('NOT_FOUND');
  }
  if (src.speakersStatus !== 'done' || src.speakerCount === null) {
    return pmFail('WRONG_STATE', MESSAGES.notDone);
  }
  const clean = cleanNames(names);
  if (clean === 'type') return raw(400, 'VALIDATION', MESSAGES.names);
  if (clean === 'long') return raw(400, 'VALIDATION', MESSAGES.tooLong);
  const count = src.speakerCount;
  const merged = { ...src.speakerNames };
  for (const [k, name] of Object.entries(clean)) {
    const n = Number(k);
    if (!/^[1-9]\d*$/.test(k) || n > count) return raw(400, 'VALIDATION', MESSAGES.unknown);
    if (name) merged[k] = name;
    else delete merged[k];
  }
  if (!(await setSpeakerNames(eventId, sourceId, merged))) {
    return pmFail('WRONG_STATE', MESSAGES.notDone);
  }
  const fresh = await repo.getSource(eventId, sourceId, 'audio');
  if (!fresh) return pmFail('NOT_FOUND');
  return ok({ source: toRecordingView(fresh) });
}
