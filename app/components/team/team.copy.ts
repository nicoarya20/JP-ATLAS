/** Indonesian copy for the Team list; components read it through `useT('team')`, this export is the source for code without a hook. */
import type { PmCode } from '@server/pm/errors';
import { teamId } from '~/i18n/team.id';

export const TEAM_COPY = teamId.list;

/** Replaces the message of a known code; anything else keeps the generic wording. */
export const TEAM_ERROR_MESSAGES: Partial<Record<PmCode, string>> = teamId.errors;
