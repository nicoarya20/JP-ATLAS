/**
 * POST /api/ai-providers/meeting_speakers/sample: the "Uji" of the speaker-separation slot. Takes one
 * recording (multipart `file`, the meeting-recording types up to 25 MB), sends it to the saved
 * AssemblyAI slot and answers the speaker-labelled transcript. Super-admin only; nothing is stored.
 */
import { Elysia, status, t } from 'elysia';
import { DIARIZE_MAX_WAIT_MS } from '../ai/adapters/assemblyai.adapter';
import { AI_FEATURE_LABEL } from '../ai/ai.features';
import { checkTestRate } from '../ai/ai.provider-test';
import { resolveAi } from '../ai/ai.resolve';
import { runSpeakerTest } from '../ai/ai.speakers-test';
import { AUDIT_ACTIONS, audit } from '../audit';
import { NOTE_AUDIO_MAX_BYTES, sniffAudio } from '../event/note-recordings.storage';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';
import { hostOf } from './ai-providers';

/** Idle allowance on top of the provider wait, so the connection outlives the slowest poll. */
const IDLE_MARGIN_SECONDS = 30;
const MS_PER_SECOND = 1000;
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
    server?.timeout(request, Math.ceil(DIARIZE_MAX_WAIT_MS / MS_PER_SECOND) + IDLE_MARGIN_SECONDS);
    const result = await runSpeakerTest(cfg, new Blob([bytes]), user.id);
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
    return result;
  },
  { body: t.Object({ file: t.Optional(t.File()) }) },
);
