/**
 * The print page of the meeting minutes without the app shell: a small on-screen toolbar ("Cetak /
 * Simpan PDF" opens the browser's print dialog, "Kembali" returns to the notes), the print CSS, and
 * the document. The browser's "Save as PDF" makes the file (owner decision 2 Dec 2026).
 */
import { Box, Button, Group } from '@mantine/core';
import type { MinutesView } from '@server/event/minutes.print';
import { FiArrowLeft, FiPrinter } from 'react-icons/fi';
import { Link } from 'react-router';
import { useT } from '~/i18n';
import { MinutesDocument, useMinutesFooter } from './MinutesDocument';
import { minutesPrintCss, PAGE_CLASS, SCREEN_ONLY_CLASS } from './minutes-print.styles';

type Props = { view: MinutesView; timeZone: string };

export function MinutesPrintView({ view, timeZone }: Props) {
  const M = useT('eventMinutes');
  const footer = useMinutesFooter(view.review, timeZone);
  return (
    <Box className={PAGE_CLASS} p={{ base: 'md', sm: 'xl' }}>
      <style
        // biome-ignore lint/security/noDangerouslySetInnerHtml: generated CSS; user text is escaped by cssString
        dangerouslySetInnerHTML={{ __html: minutesPrintCss(footer, M.doc.pageOf) }}
      />
      <Group
        className={SCREEN_ONLY_CLASS}
        justify="space-between"
        wrap="wrap"
        gap="xs"
        maw="210mm"
        mx="auto"
        mb="md"
      >
        <Button
          component={Link}
          to={`/app/events/${view.event.id}/notes`}
          variant="subtle"
          px="xs"
          leftSection={<FiArrowLeft size="1.25em" aria-hidden />}
        >
          {M.toolbar.back}
        </Button>
        <Button
          leftSection={<FiPrinter size="1.25em" aria-hidden />}
          onClick={() => window.print()}
        >
          {M.toolbar.print}
        </Button>
      </Group>
      <MinutesDocument view={view} timeZone={timeZone} />
    </Box>
  );
}
