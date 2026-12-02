/**
 * Task wording in one place: `useTaskCopy()` hands a component the constants the old `*.copy.ts` files
 * exported, in the page language. Code without a hook (loaders, toasts) calls `taskCopy(locale)`.
 */
import {
  TASK_CHECKLIST_MAX_ITEMS,
  TASK_CHECKLIST_TEXT_MAX,
  TASK_COMMENT_MAX,
} from '@server/task/task.limits';
import { useLocale } from '~/i18n';
import { NAMESPACES, type NamespaceMessages } from '~/i18n/registry';
import type { Locale } from '~/i18n/types';

const cache = new Map<Locale, ReturnType<typeof build>>();

/** The task constants of one language, named like the Indonesian `*.copy.ts` exports they replace. */
export function taskCopy(locale: Locale): TaskCopy {
  let copy = cache.get(locale);
  if (!copy) {
    copy = build(locale);
    cache.set(locale, copy);
  }
  return copy;
}

function build(locale: Locale) {
  const t = NAMESPACES.tasks[locale] as NamespaceMessages<'tasks'>;
  const body = NAMESPACES.taskBody[locale] as NamespaceMessages<'taskBody'>;
  const form = NAMESPACES.taskForm[locale] as NamespaceMessages<'taskForm'>;
  const views = NAMESPACES.taskViews[locale] as NamespaceMessages<'taskViews'>;
  return {
    NOT_FOUND_TEXT: t.notFound,
    NEW_TASK_LABEL: t.newTask,
    STATE_CONFLICT_TEXT: t.stateConflict,
    NEXT_STEP_LABELS: t.nextStep,
    SCHEDULE_GROUP_LABELS: t.schedule,
    LIST_COPY: t.list,
    EMPTY_COPY: t.empty,
    ACTION_COPY: t.action,
    DELETE_COPY: t.delete,
    TASK_ERROR_MESSAGES: t.errors,
    PAGE_COPY: t.page,
    FILTER_COPY: t.filter,
    PROJECT_TAB_COPY: t.projectTab,
    DETAIL_COPY: t.detail,
    REASON_COPY: t.reason,
    CANCEL_CATEGORY_LABELS: t.cancelCategory,
    CLOSED_PROJECT_NOTE: t.closedProject,
    // The step and comment limits are numbers of the server; the dictionary takes them as arguments.
    CHECKLIST_COPY: { ...body.checklist, full: body.checklist.full(TASK_CHECKLIST_MAX_ITEMS) },
    TIMELINE_COPY: body.timeline,
    COMMENT_COPY: {
      ...body.comment,
      max: TASK_COMMENT_MAX,
      counter: (n: number) => body.comment.counter(n, TASK_COMMENT_MAX),
    },
    ACTIVITY_COPY: body.activity,
    TASK_FORM_COPY: form.form,
    WRITE_COPY: form.write,
    TASK_GANTT_COPY: views.gantt,
    KANBAN_COPY: views.kanban,
    TASK_VIEW_COPY: views.view,
  };
}

export type TaskCopy = ReturnType<typeof build>;

/** The task constants in the language of the page. */
export function useTaskCopy(): TaskCopy {
  return taskCopy(useLocale());
}

/** The refusal sentences services share with the form (`TASK_WRITE_MESSAGES`), in one language, with the server's limits filled in. */
export function writeMessages(locale: Locale) {
  const m = NAMESPACES.taskForm[locale].writeMessages;
  return {
    emptyTitle: m.emptyTitle,
    emptyStep: m.emptyStep,
    assigneeNotWorker: m.assigneeNotWorker,
    kindNotInProject: m.kindNotInProject,
    noDefaultKind: m.noDefaultKind,
    startAfterDue: m.startAfterDue,
    phaseNotInProject: m.phaseNotInProject,
    stepTooLong: m.stepTooLong(TASK_CHECKLIST_TEXT_MAX),
    tooManySteps: m.tooManySteps(TASK_CHECKLIST_MAX_ITEMS),
    emptyComment: m.emptyComment,
    commentTooLong: m.commentTooLong(TASK_COMMENT_MAX),
    nothingToChange: m.nothingToChange,
  };
}

/**
 * The server writes these sentences in Indonesian (the API has one voice for keys and scripts); the
 * page shows the same sentence in its own language. Anything not in the list passes through.
 */
export function serviceMessageText(message: string, locale: Locale): string {
  if (locale === 'id') return message;
  const id = writeMessages('id') as Record<string, string>;
  const key = Object.keys(id).find((k) => id[k] === message);
  return key ? (writeMessages(locale) as Record<string, string>)[key] : message;
}
