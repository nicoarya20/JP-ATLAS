/**
 * POST /api/ai-providers/meeting_speakers/sample: the "Uji" of the speaker-separation slot. Takes one
 * recording (multipart `file`, the meeting-recording types up to 25 MB), sends it to the saved
 * AssemblyAI slot and answers the speaker-labelled transcript. Super-admin only; nothing is stored.
 */
import { Elysia, status, t } from 'elysia';
import { AI_FEATURE_LABEL } from '../ai/ai.features';
import { checkTestRate } from '../ai/ai.provider-test';
import { resolveAi } from '../ai/ai.resolve';
import { runSpeakerTest } from '../ai/ai.speakers-test';
import { AUDIT_ACTIONS, audit } from '../audit';
import { NOTE_AUDIO_MAX_BYTES, sniffAudio } from '../event/note-recordings.storage';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';
import { hostOf } from './ai-providers';

/** Bun's per-request idle timeout accepts 0-255 s; the sample has to finish inside it. */
export const BUN_IDLE_TIMEOUT_MAX_SECONDS = 255;
/** Longest the sample waits for AssemblyAI; below the idle cap with room for the clean-up DELETE. */
export const SAMPLE_MAX_WAIT_MS = 240_000;
const MS_PER_SECOND = 1000;
/** Idle allowance on top of the sample wait: the clean-up DELETE runs after a give-up. */
const IDLE_MARGIN_SECONDS = 15;
/** Idle timeout this request asks Bun for (255 s at most). */
export const SAMPLE_IDLE_TIMEOUT_SECONDS = Math.min(
  BUN_IDLE_TIMEOUT_MAX_SECONDS,
  Math.ceil(SAMPLE_MAX_WAIT_MS / MS_PER_SECOND) + IDLE_MARGIN_SECONDS,
);
const MAX_MB = NOTE_AUDIO_MAX_BYTES / (1024 * 1024);

export const aiProvidersSpeakersApi = new Elysia({ prefix: '/ai-providers' }).post(
  '/meeting_speakers/sample',
  async ({ request, body, server }) => {
    const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
    const file = body.file;
    if (!(file instanceof Blob) || file.size === 0) {
      return status(400, { error: 'Pilih berkas rekaman dulu.', code: 'FILE_REQUIRED' });
    }
    if (file.size > NOTE_AUDIO_MAX_BYTES) {
      return status(413, {
        error: `Rekaman terlalu besar. Maksimal ${MAX_MB} MB.`,
        code: 'FILE_TOO_LARGE',
      });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!sniffAudio(bytes)) {
      return status(415, {
        error: 'Jenis berkas tidak didukung. Pakai MP3, M4A, WAV, WebM, OGG, atau FLAC.',
        code: 'UNSUPPORTED_MEDIA',
      });
    }
    const cfg = await resolveAi('meeting_speakers');
    if (!cfg) {
      return status(409, {
        error: 'Pemisah pembicara belum diatur. Simpan slot AssemblyAI yang aktif dengan key dulu.',
        code: 'AI_DISABLED',
      });
    }
    const rate = checkTestRate(user.id);
    if (rate.limited) {
      return status(429, {
        error: `Terlalu sering menguji. Coba lagi dalam ${Math.ceil(rate.retryAfterMs / MS_PER_SECOND)} detik.`,
        code: 'AI_TEST_RATE_LIMITED',
      });
    }
    // The provider may take minutes; keep this connection open past the server-wide idle timeout.
    server?.timeout(request, SAMPLE_IDLE_TIMEOUT_SECONDS);
    const result = await runSpeakerTest(cfg, new Blob([bytes]), user.id, {
      maxWaitMs: SAMPLE_MAX_WAIT_MS,
    });
    void audit({
      actor: user,
      headers: request.headers,
      action: AUDIT_ACTIONS.AI_PROVIDER_TEST,
      targetType: 'ai_provider',
      targetId: 'meeting_speakers',
      summary: `Uji rekaman "${AI_FEATURE_LABEL.meeting_speakers}": ${result.ok ? 'berhasil' : 'gagal'}`,
      meta: {
        feature: 'meeting_speakers',
        role: 'primary',
        adapter: cfg.adapter,
        host: hostOf(cfg.baseUrl),
        model: cfg.model,
        keyChanged: false,
        ok: result.ok,
      },
    });
    if (!result.ok && result.failure === 'timeout') {
      return status(504, {
        error:
          'Rekaman terlalu lama diproses untuk uji. Coba berkas berdurasi 15 menit atau kurang.',
        code: 'AI_SAMPLE_TIMEOUT',
      });
    }
    return result;
  },
  { body: t.Object({ file: t.Optional(t.File()) }) },
);
