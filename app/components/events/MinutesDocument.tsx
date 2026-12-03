/**
 * The printed meeting minutes (owner decision 2 Dec 2026): header facts, the notes text, decisions,
 * information, open questions, follow-up tasks, the optional appendices (transcript, photos) and
 * the "reviewed by" footer. An event without a project has no outcomes, so it prints neither the
 * four outcome sections nor, when nobody is recorded as marking it final, the "reviewed by" clause.
 * Pure rendering of a `MinutesView`; dates in the team zone.
 */
import { Box, Image, List, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core';
import type { MinutesTask, MinutesView } from '@server/event/minutes.print';
import { type Locale, longDayText, useLocale, useT } from '~/i18n';
import {
  formatEventDay,
  formatEventTime,
  formatTimeRange,
  locationLabel,
} from '~/lib/events-format';
import { APPENDIX_CLASS, MINUTES_CLASS } from './minutes-print.styles';

/** Shown for a fact or cell with no value; not a word, so it needs no translation. */
const EMPTY = '—';

type Props = { view: MinutesView; timeZone: string };

/** "Disusun dengan bantuan AI, ditinjau oleh … pada …" in the reader's language. */
export function useMinutesFooter(view: MinutesView, timeZone: string): string {
  const D = useT('eventMinutes').doc;
  const locale = useLocale();
  const { review } = view;
  if (!view.withOutcomes && !review.by) return D.footerUnreviewed;
  const at = review.at ? formatEventDay(review.at, timeZone, locale) : EMPTY;
  return D.footer(review.by ?? D.unknownReviewer, at);
}

const dueText = (d: string | null, locale: Locale) =>
  d ? longDayText(new Date(`${d}T00:00:00Z`), locale, { timeZone: 'UTC', year: true }) : EMPTY;

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <Text component="dt" size="xs" c="dimmed" fw={700}>
        {label}
      </Text>
      <Text component="dd" size="sm" m={0} style={{ overflowWrap: 'anywhere' }}>
        {value || EMPTY}
      </Text>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Stack component="section" gap="xs">
      <Title order={2} fz="lg">
        {title}
      </Title>
      {children}
    </Stack>
  );
}

function Items({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <Text size="sm">{empty}</Text>;
  return (
    <List size="sm" spacing={4}>
      {items.map((text, i) => (
        // Texts may repeat; the position is the stable key within one printed document.
        // biome-ignore lint/suspicious/noArrayIndexKey: static list, never reordered
        <List.Item key={i} style={{ overflowWrap: 'anywhere' }}>
          {text}
        </List.Item>
      ))}
    </List>
  );
}

function Tasks({ tasks, hidden }: { tasks: MinutesTask[]; hidden: number }) {
  const D = useT('eventMinutes').doc;
  const status = useT('common').taskStatus;
  const locale = useLocale();
  if (tasks.length === 0) {
    return <Text size="sm">{hidden > 0 ? D.tasksHidden(hidden) : D.tasksEmpty}</Text>;
  }
  return (
    <Box className="mk-minutes-scroll" style={{ overflowX: 'auto' }}>
      <Table withTableBorder withColumnBorders fz="sm" miw={520}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{D.colTask}</Table.Th>
            <Table.Th>{D.colAssignee}</Table.Th>
            <Table.Th>{D.colDue}</Table.Th>
            <Table.Th>{D.colStatus}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {tasks.map((t) => (
            <Table.Tr key={t.id}>
              <Table.Td style={{ overflowWrap: 'anywhere' }}>{`#${t.number} ${t.title}`}</Table.Td>
              <Table.Td>{t.assignee ?? EMPTY}</Table.Td>
              <Table.Td>{dueText(t.dueDate, locale)}</Table.Td>
              <Table.Td>{status[t.status]}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function Appendices({ view, timeZone }: Props) {
  const D = useT('eventMinutes').doc;
  const locale = useLocale();
  const when = (iso: string) =>
    `${formatEventDay(iso, timeZone, locale)} ${formatEventTime(iso, timeZone, locale)}`;
  return (
    <>
      {view.transcripts && (
        <Box className={APPENDIX_CLASS}>
          <Section title={D.appendixTranscript}>
            {view.transcripts.length === 0 && <Text size="sm">{D.transcriptEmpty}</Text>}
            {view.transcripts.map((t, i) => (
              <Stack key={t.id} gap={4}>
                <Title order={3} fz="md">
                  {D.recordingHeading(i + 1, when(t.createdAt))}
                </Title>
                <Text size="sm" className="mk-minutes-pre">
                  {t.text}
                </Text>
              </Stack>
            ))}
          </Section>
        </Box>
      )}
      {view.photos && (
        <Box className={APPENDIX_CLASS}>
          <Section title={D.appendixPhotos}>
            {view.photos.length === 0 && <Text size="sm">{D.photosEmpty}</Text>}
            {view.photos.map((p, i) => (
              <figure key={p.id}>
                <Image src={p.imageUrl} alt={D.photoAlt(i + 1)} radius="sm" />
              </figure>
            ))}
          </Section>
        </Box>
      )}
    </>
  );
}

export function MinutesDocument({ view, timeZone }: Props) {
  const D = useT('eventMinutes').doc;
  const locale = useLocale();
  const footer = useMinutesFooter(view, timeZone);
  const e = view.event;
  return (
    <Box component="article" className={MINUTES_CLASS} p={{ base: 'md', sm: 'xl' }}>
      <Stack gap="lg">
        <Stack gap={4}>
          <Text size="sm" c="dimmed" fw={700}>
            {D.kicker}
          </Text>
          <Title order={1} style={{ overflowWrap: 'anywhere' }}>
            {e.title}
          </Title>
        </Stack>
        <SimpleGrid component="dl" cols={{ base: 1, sm: 2 }} spacing="sm" m={0}>
          <Fact label={D.project} value={e.project} />
          <Fact label={D.date} value={formatEventDay(e.startsAt, timeZone, locale)} />
          <Fact label={D.time} value={formatTimeRange(e, timeZone, locale)} />
          <Fact label={D.place} value={locationLabel(e, locale)} />
          <Fact label={D.organiser} value={e.organiser} />
          <Fact label={D.attendees} value={e.attendees.join(', ')} />
        </SimpleGrid>
        <Section title={D.summary}>
          <Text size="sm" className="mk-minutes-pre">
            {view.body.trim() || D.summaryEmpty}
          </Text>
        </Section>
        {view.withOutcomes && (
          <>
            <Section title={D.decisions}>
              <Items items={view.decisions} empty={D.empty} />
            </Section>
            <Section title={D.information}>
              <Items items={view.information} empty={D.empty} />
            </Section>
            <Section title={D.questions}>
              <Items items={view.questions} empty={D.empty} />
            </Section>
            <Section title={D.tasks}>
              <Tasks tasks={view.tasks} hidden={view.hiddenTaskCount} />
            </Section>
          </>
        )}
        <Appendices view={view} timeZone={timeZone} />
        <Text component="footer" size="xs" c="dimmed" data-testid="minutes-footer">
          {footer}
        </Text>
      </Stack>
    </Box>
  );
}
