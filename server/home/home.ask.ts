/**
 * Ask Data without a model: three fixed questions answered from facts the page has already read.
 * The answer text comes from templates, so it can only say what the numbers say. Free-text questions
 * need a real assistant and are not offered.
 */
import { tServer } from '../i18n/translate';
import { DEFAULT_LOCALE, type Locale } from '../locale';
import { diffDays } from '../metrics/dates';
import type { IsoDate } from '../metrics/types';
import type { ProjectCondition } from '../pm/enums';
import type { LoadFact, OverdueFact } from './home.ask.query';
import type { AskAnswer, AskBar, HomeProject } from './home.dto';
import { isReadyToClose, readyToCloseOf } from './home.summary';

export type AskInput = {
  /** My running projects, as shown in "Proyek saya". */
  projects: readonly HomeProject[];
  overdue: OverdueFact | null;
  busiest: readonly LoadFact[];
  today: IsoDate;
};

type HomeServerCopy = ReturnType<typeof tServer<'home'>>['server'];

const PERCENT_FULL = 100;
const CONDITION_RANK: Record<ProjectCondition, number> = { off_track: 0, at_risk: 1, on_track: 2 };
const NO_PERCENT = PERCENT_FULL + 1;

const percentOf = (p: HomeProject) => p.progress.percent ?? NO_PERCENT;

/**
 * Most behind: worst condition first, then the lowest progress. Projects without tasks cannot be
 * judged, and a project whose every task is done is not behind even past its due date (QC-04).
 */
function mostBehind(projects: readonly HomeProject[]): HomeProject | undefined {
  return projects
    .filter((p) => p.progress.total > 0 && !isReadyToClose(p))
    .sort(
      (a, b) =>
        (a.condition ? CONDITION_RANK[a.condition] : 2) -
          (b.condition ? CONDITION_RANK[b.condition] : 2) ||
        percentOf(a) - percentOf(b) ||
        a.name.localeCompare(b.name),
    )[0];
}

function behind({ projects, today }: AskInput, t: HomeServerCopy): AskAnswer {
  const { ask: ASK_COPY } = t;
  const key = 'behind';
  const question = t.askQuestions[key];
  const first = projects[0];
  if (!first) return { key, question, answer: ASK_COPY.noProjects, bars: [] };
  const worst = mostBehind(projects);
  const bars = projects.map(
    (p): AskBar => ({
      label: p.name,
      pct: p.progress.percent ?? 0,
      display: p.progress.percent === null ? ASK_COPY.noTasks : `${p.progress.percent}%`,
    }),
  );
  const ready = readyToCloseOf(projects);
  const close = ready ? t.briefing.readyToClose(ready) : null;
  if (!worst) {
    return { key, question, answer: close ?? ASK_COPY.behindNoTasks(first.name), bars };
  }
  const dueIn = worst.dueDate ? diffDays(today, worst.dueDate) : null;
  const answer = ASK_COPY.behind(worst.name, worst.progress.done, worst.progress.total, dueIn);
  return { key, question, answer: close ? `${answer} ${close}` : answer, bars };
}

function stalled({ overdue, today }: AskInput, t: HomeServerCopy): AskAnswer {
  const { ask: ASK_COPY } = t;
  const key = 'stalled';
  const question = t.askQuestions[key];
  if (!overdue) return { key, question, answer: ASK_COPY.noStalled, bars: [] };
  const days = diffDays(overdue.dueDate, today);
  return {
    key,
    question,
    answer: ASK_COPY.stalled(overdue.title, overdue.projectName, days),
    bars: [],
  };
}

function busiest({ busiest: people }: AskInput, t: HomeServerCopy): AskAnswer {
  const { ask: ASK_COPY } = t;
  const key = 'busiest';
  const question = t.askQuestions[key];
  const top = people[0];
  if (!top) return { key, question, answer: ASK_COPY.noBusiest, bars: [] };
  return {
    key,
    question,
    answer: ASK_COPY.busiest(top.name, top.open),
    bars: people.map((p) => ({
      label: p.name,
      pct: Math.round((PERCENT_FULL * p.open) / top.open),
      display: ASK_COPY.tasks(p.open),
    })),
  };
}

/** The three answers in the order the suggestions are shown. */
export function composeAsk(input: AskInput, locale: Locale = DEFAULT_LOCALE): AskAnswer[] {
  const t = tServer(locale, 'home').server;
  return [behind(input, t), stalled(input, t), busiest(input, t)];
}
