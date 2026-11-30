/** Request schemas of the meeting outcome routes (`/api/app/events/:id/outcomes*`). */
import { t } from 'elysia';
import { MEETING_OUTCOME_TEXT_MAX } from '../ai/meeting.limits';
import { EVENT_OUTCOME_KINDS } from '../pm/enums';
import { oneOf } from './app-common';

/** Event id and outcome id in the path. */
export const OutcomeParams = t.Object({
  id: t.String({ minLength: 1 }),
  outcomeId: t.String({ minLength: 1 }),
});

/** The minutes' `updated_at` the caller loaded; a newer save answers 409 `NOTE_CONFLICT`. */
export const ExtractBody = t.Object(
  { baseUpdatedAt: t.String({ minLength: 1 }) },
  { additionalProperties: false },
);

/** One outcome edit; the service trims the text and checks the kind's own length limit. */
export const PatchOutcomeBody = t.Object(
  {
    text: t.Optional(t.String({ maxLength: MEETING_OUTCOME_TEXT_MAX })),
    assigneeId: t.Optional(t.Nullable(t.String({ minLength: 1 }))),
    dueDate: t.Optional(t.Nullable(t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' }))),
    kind: t.Optional(oneOf(EVENT_OUTCOME_KINDS)),
    status: t.Optional(oneOf(['draft', 'discarded'] as const)),
  },
  { additionalProperties: false },
);

/** The `note.revision` the reviewer saw; an edit or re-extraction since answers 409. */
export const ConfirmBody = t.Object(
  { revision: t.Integer({ minimum: 0 }) },
  { additionalProperties: false },
);
