/**
 * Daily briefing of the Beranda: a few plain sentences put together by rules from numbers the page
 * already holds. No model is involved, so the same data always reads the same and nothing is invented.
 */
import { tServer } from '../i18n/translate';
import { DEFAULT_LOCALE, type Locale } from '../locale';
import type { ProjectCondition } from '../pm/enums';
import type { HomeProject } from './home.dto';

export type BriefingInput = {
  overdueTotal: number;
  /** The most overdue task of mine, when any. */
  oldestOverdue: { title: string; days: number } | null;
  awaitingReviewTotal: number;
  todayTasks: number;
  todayEvents: number;
  /** The worst of my running projects when it is late or at risk. */
  attention: { name: string; condition: ProjectCondition; reason: string | null } | null;
  /** A running project whose every task is done, plus how many more are in the same state. */
  readyToClose: ReadyToClose | null;
};

export type ReadyToClose = { name: string; others: number };

/** Every task is done: the project is not behind, it only waits for someone to mark it Selesai. */
export const isReadyToClose = (p: HomeProject): boolean =>
  p.progress.total > 0 && p.progress.done === p.progress.total;

const needsLook = (p: HomeProject) =>
  (p.condition === 'at_risk' || p.condition === 'off_track') && !isReadyToClose(p);

/** The first project (worst first, as the list is) whose every task is done, or null. */
export function readyToCloseOf(projects: readonly HomeProject[]): ReadyToClose | null {
  const ready = projects.filter(isReadyToClose);
  const first = ready[0];
  return first ? { name: first.name, others: ready.length - 1 } : null;
}

/**
 * The project facts of the briefing from "Proyek saya" (worst first): the first one that needs a
 * look, skipping finished ones, whose lateness is only the missing "Selesai" mark, and those finished ones.
 */
export function briefingProjects(
  projects: readonly HomeProject[],
): Pick<BriefingInput, 'attention' | 'readyToClose'> {
  const look = projects.find(needsLook);
  return {
    attention:
      look?.condition != null
        ? { name: look.name, condition: look.condition, reason: look.reason }
        : null,
    readyToClose: readyToCloseOf(projects),
  };
}

/**
 * Sentences in order of urgency: overdue, review, the day, the project that needs a look, then the
 * finished project to close; calm days say so once.
 */
export function composeBriefing(i: BriefingInput, locale: Locale = DEFAULT_LOCALE): string[] {
  const copy = tServer(locale, 'home').server.briefing;
  const lines: string[] = [];
  if (i.overdueTotal > 0 && i.oldestOverdue) {
    const { title, days } = i.oldestOverdue;
    lines.push(
      i.overdueTotal === 1
        ? copy.overdueOne(title, days)
        : copy.overdueMany(i.overdueTotal, title, days),
    );
  }
  if (i.awaitingReviewTotal > 0) lines.push(copy.review(i.awaitingReviewTotal));
  if (i.todayTasks > 0 || i.todayEvents > 0) lines.push(copy.today(i.todayTasks, i.todayEvents));
  if (i.attention) {
    const { name, condition, reason } = i.attention;
    lines.push(copy.attention(name, condition === 'off_track', reason));
  }
  if (i.readyToClose) lines.push(copy.readyToClose(i.readyToClose));
  return lines.length > 0 ? lines : [copy.nothing];
}
