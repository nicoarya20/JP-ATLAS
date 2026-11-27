/**
 * Frozen wire shapes for the project plan (S5a): phases, milestones, deadline extensions and condition
 * overrides. Pure and browser-safe (types plus row mappers, no DB import), so the API, the UI and tests
 * share one contract. Field names follow R02: `title`, `endDate`, `oldDueDate`, `extendedBy`, `setBy`.
 */
import type { ConditionMilestone, ConditionOverride } from '../metrics/condition';
import type { ExtensionReasonCategory, PhaseStatus, ProjectCondition } from '../pm/enums';
import {
  effectivePhaseStatus,
  NO_PHASE_TASKS,
  type PhaseStatusSource,
  type PhaseTaskStats,
} from './project-plan.derive';

export type { PhaseStatusSource } from './project-plan.derive';

export type PhaseDto = {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  /** 0-based display order inside the project; not unique, see `project_phase.position`. */
  position: number;
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  /** What the phase shows: derived from its tasks, unless `statusSource` is `manual` (H-B10). */
  status: PhaseStatus;
  /** `auto` = from the tasks; `manual` = a manager set it by hand (send `status: null` to go back). */
  statusSource: PhaseStatusSource;
  startedAt: string | null; // ISO instant
  finishedAt: string | null; // ISO instant
  taskCount: number;
  doneCount: number;
};

export type MilestoneDto = {
  id: string;
  projectId: string;
  phaseId: string | null;
  title: string;
  description: string | null;
  dueDate: string; // YYYY-MM-DD
  reachedAt: string | null; // ISO instant; null = not reached yet
};

/** A phase as the project list carries it for the Gantt view: only what a bar needs. */
export type ProjectListPhase = {
  id: string;
  name: string;
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  /** Same rule as `PhaseDto.status`: derived from the tasks unless set by hand. */
  status: PhaseStatus;
};

export type ProjectListMilestone = {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  reachedAt: string | null; // ISO instant; null = not reached yet
  phaseId: string | null;
};

/** Plan of one list item, present only when the list was asked for it (`rencana=1`). */
export type ProjectListPlan = { phases: ProjectListPhase[]; milestones: ProjectListMilestone[] };

export type DeadlineExtensionDto = {
  id: string;
  projectId: string;
  oldDueDate: string; // YYYY-MM-DD
  newDueDate: string; // YYYY-MM-DD
  reasonCategory: ExtensionReasonCategory;
  reason: string;
  /** Account id; null once that account was deleted (FK is SET NULL). */
  extendedBy: string | null;
  /** Display name from the join; null when the account is gone or the query did not join users. */
  extendedByName: string | null;
  createdAt: string; // ISO instant
};

export type ConditionOverrideDto = {
  id: string;
  projectId: string;
  condition: ProjectCondition;
  reason: string;
  setBy: string | null;
  setByName: string | null;
  expiresAt: string | null; // ISO instant; null = until cleared by hand
  clearedAt: string | null; // ISO instant
  createdAt: string; // ISO instant
};

// Row shapes are written out (not `$inferSelect`) so this file never imports the DB schema.
export type PhaseRow = Omit<
  PhaseDto,
  'startedAt' | 'finishedAt' | 'taskCount' | 'doneCount' | 'statusSource'
> & {
  statusManual: boolean;
  startedAt: Date | null;
  finishedAt: Date | null;
};
export type MilestoneRow = Omit<MilestoneDto, 'reachedAt'> & { reachedAt: Date | null };
export type DeadlineExtensionRow = Omit<DeadlineExtensionDto, 'createdAt' | 'extendedByName'> & {
  createdAt: Date;
  extendedByName?: string | null;
};
export type ConditionOverrideRow = Omit<
  ConditionOverrideDto,
  'expiresAt' | 'clearedAt' | 'createdAt' | 'setByName'
> & {
  expiresAt: Date | null;
  clearedAt: Date | null;
  createdAt: Date;
  setByName?: string | null;
};

/** An override as `computeCondition` reads it, with the manager's own sentence kept for display. */
export type ConditionOverrideInput = ConditionOverride & { readonly reason: string };

/** What the S5 condition needs besides tasks: the project's milestones and its not-cleared overrides. */
export type ConditionPlanInput = {
  readonly milestones: readonly ConditionMilestone[];
  readonly overrides: readonly ConditionOverrideInput[];
};

/** Plan input of a project with no milestones and no overrides. */
export const NO_CONDITION_PLAN: ConditionPlanInput = { milestones: [], overrides: [] };

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

/** The wire phase; its status is resolved here (`effectivePhaseStatus`), never by the caller. */
export function toPhaseDto(row: PhaseRow, stats: PhaseTaskStats = NO_PHASE_TASKS): PhaseDto {
  const shown = effectivePhaseStatus(row, stats);
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    description: row.description,
    position: row.position,
    startDate: row.startDate,
    endDate: row.endDate,
    status: shown.status,
    statusSource: shown.statusSource,
    startedAt: iso(shown.startedAt),
    finishedAt: iso(shown.finishedAt),
    taskCount: stats.taskCount,
    doneCount: stats.doneCount,
  };
}

export function toMilestoneDto(row: MilestoneRow): MilestoneDto {
  return {
    id: row.id,
    projectId: row.projectId,
    phaseId: row.phaseId,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    reachedAt: iso(row.reachedAt),
  };
}

export function toDeadlineExtensionDto(row: DeadlineExtensionRow): DeadlineExtensionDto {
  return {
    id: row.id,
    projectId: row.projectId,
    oldDueDate: row.oldDueDate,
    newDueDate: row.newDueDate,
    reasonCategory: row.reasonCategory,
    reason: row.reason,
    extendedBy: row.extendedBy,
    extendedByName: row.extendedByName ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toConditionOverrideDto(row: ConditionOverrideRow): ConditionOverrideDto {
  return {
    id: row.id,
    projectId: row.projectId,
    condition: row.condition,
    reason: row.reason,
    setBy: row.setBy,
    setByName: row.setByName ?? null,
    expiresAt: iso(row.expiresAt),
    clearedAt: iso(row.clearedAt),
    createdAt: row.createdAt.toISOString(),
  };
}
