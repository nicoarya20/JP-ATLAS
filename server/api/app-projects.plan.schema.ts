/** Params and body schemas of the project plan routes (`app-projects.plan.ts`), split out to keep the route file within budget. */
import { t } from 'elysia';
import { PHASE_STATUSES } from '../pm/enums';
import {
  MILESTONE_DESCRIPTION_MAX,
  MILESTONE_TITLE_MAX,
  PHASE_DESCRIPTION_MAX,
  PHASE_NAME_MAX,
} from '../project/project.limits';
import { IdParam, oneOf } from './app-common';

const strict = { additionalProperties: false } as const;
export const PhaseParams = t.Object({ ...IdParam.properties, phaseId: t.String({ minLength: 1 }) });
export const MilestoneParams = t.Object({ ...IdParam.properties, mid: t.String({ minLength: 1 }) });
// Shape only; the services reject impossible dates such as 2026-02-30 and an end before the start.
const date = t.Nullable(t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' }));
const text = (max: number) => t.Nullable(t.String({ maxLength: max }));

const PhaseFields = {
  description: t.Optional(text(PHASE_DESCRIPTION_MAX)),
  startDate: t.Optional(date),
  endDate: t.Optional(date),
};
const PhaseName = t.String({ minLength: 1, maxLength: PHASE_NAME_MAX });
export const CreatePhaseBody = t.Object({ name: PhaseName, ...PhaseFields }, strict);
export const UpdatePhaseBody = t.Object(
  {
    name: t.Optional(PhaseName),
    // null = back to the automatic status derived from the phase's tasks (H-B10).
    status: t.Optional(t.Union([oneOf(PHASE_STATUSES), t.Null()])),
    ...PhaseFields,
  },
  strict,
);
export const ReorderBody = t.Object({ ids: t.Array(t.String({ minLength: 1 })) }, strict);

const MilestoneTitle = t.String({ minLength: 1, maxLength: MILESTONE_TITLE_MAX });
const MilestoneFields = {
  description: t.Optional(text(MILESTONE_DESCRIPTION_MAX)),
  phaseId: t.Optional(t.Nullable(t.String({ minLength: 1 }))),
};
const dueDate = t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' });
export const CreateMilestoneBody = t.Object(
  { title: MilestoneTitle, dueDate, ...MilestoneFields },
  strict,
);
export const UpdateMilestoneBody = t.Object(
  { title: t.Optional(MilestoneTitle), dueDate: t.Optional(dueDate), ...MilestoneFields },
  strict,
);
