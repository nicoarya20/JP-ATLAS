import { Button, FileInput, Paper, ScrollArea, Stack, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { FiMic, FiUsers } from 'react-icons/fi';
import { notify } from '~/components/ui/notify';
import { useT } from '~/i18n';
import {
  clockText,
  isSampleTooLarge,
  outcomeFailureText,
  runSpeakerSample,
  SAMPLE_MAX_MB,
  type SpeakerTestOutcome,
  sampleErrorText,
} from '~/lib/ai-speakers-api';

type Success = Extract<SpeakerTestOutcome, { ok: true }>;
const MS_PER_SECOND = 1000;
const RESULT_MAX_HEIGHT = 360;
const ACCEPT = 'audio/*,.mp3,.m4a,.wav,.webm,.ogg,.flac';

function SpeakerResult({ result }: { result: Success }) {
  const t = useT('aiSpeakers');
  const lastEnd = result.utterances.at(-1)?.endMs ?? 0;
  const seconds = result.durationSeconds ?? lastEnd / MS_PER_SECOND;
  return (
    <Stack gap="xs" aria-label={t.sample.resultLabel}>
      <Text size="sm" fw={700}>
        {t.sample.summary(result.speakerCount, clockText(seconds))}
      </Text>
      {result.utterances.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t.sample.empty}
        </Text>
      ) : (
        <ScrollArea.Autosize mah={RESULT_MAX_HEIGHT} type="auto">
          <Stack gap="xs" component="ol" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {result.utterances.map((u) => (
              <Text key={`${u.startMs}-${u.speaker}`} component="li" size="sm">
                <Text span fw={700}>
                  {t.sample.speaker(u.speaker)}
                </Text>
                <Text span c="dimmed">
                  {' — '}
                  {clockText(u.startMs / MS_PER_SECOND)}
                  {' — '}
                </Text>
                {u.text}
              </Text>
            ))}
          </Stack>
        </ScrollArea.Autosize>
      )}
    </Stack>
  );
}

/** "Uji rekaman" of the speaker-separation slot: upload one recording, show who said what. */
export function AiSpeakerSamplePanel({ ready }: { ready: boolean }) {
  const t = useT('aiSpeakers');
  const [file, setFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Success | null>(null);
  const tooLarge = file !== null && isSampleTooLarge(file);

  const run = async () => {
    if (!file) return;
    setRunning(true);
    setResult(null);
    try {
      const outcome = await runSpeakerSample(file);
      if (outcome.ok) {
        setResult(outcome);
        notify.success(t.sample.successToast(outcome.speakerCount));
      } else {
        notify.error(t.errors.title, outcomeFailureText(outcome, t));
      }
    } catch (err) {
      notify.error(t.errors.title, sampleErrorText(err, t));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Paper withBorder p="sm" radius="md" component="section" aria-label={t.featureLabel}>
      <Stack gap="sm">
        <Title order={3} size="h5">
          {t.sample.title}
        </Title>
        <Text size="sm" c="dimmed">
          {ready ? t.sample.description : t.sample.needsSlot}
        </Text>
        <FileInput
          label={t.sample.fileLabel}
          placeholder={t.sample.filePlaceholder}
          description={t.sample.fileHint(SAMPLE_MAX_MB)}
          error={tooLarge ? t.errors.tooLarge(SAMPLE_MAX_MB) : undefined}
          accept={ACCEPT}
          leftSection={<FiMic size="1.25em" aria-hidden />}
          value={file}
          onChange={setFile}
          clearable
          disabled={!ready || running}
        />
        <Button
          leftSection={<FiUsers size="1.25em" aria-hidden />}
          loading={running}
          disabled={!ready || !file || tooLarge}
          onClick={() => void run()}
        >
          {t.sample.run}
        </Button>
        {running && (
          <Text size="xs" c="dimmed">
            {t.sample.running}
          </Text>
        )}
        {result && <SpeakerResult result={result} />}
      </Stack>
    </Paper>
  );
}
