import { describe, expect, it } from 'bun:test';
import { canConfirmOutcomes, canExtractOutcomes } from '../../server/access/event-outcome.policy';
import { ACCESS_RULES } from '../../server/access/rules';
import { ROLES } from '../../server/permissions';
import { eventRow, membership, NOW, principal, projectRow, verdict } from './event.policy.support';

// Who may turn meeting outcomes into tasks (05-events §2, Putaran 1). Nothing beyond normal task
// creation: the last check is `canCreateTask`, so its refusals come through unchanged.
const ACTOR = 'U-actor';
const member = principal(ROLES.MEMBER);
const mine = (over = {}) => eventRow({ createdBy: ACTOR, isParticipant: true, ...over });

describe('canConfirmOutcomes', () => {
  it('lets the creator who is a Member of the project confirm', () => {
    expect(verdict(canConfirmOutcomes(member, mine(), projectRow(), membership('member')))).toBe(
      'ok',
    );
  });

  it('refuses a creator who is only Pemantau in the project with NOT_MEMBER', () => {
    expect(verdict(canConfirmOutcomes(member, mine(), projectRow(), membership('viewer')))).toBe(
      'NOT_MEMBER',
    );
  });

  it("lets a manager of the event's project confirm someone else's event", () => {
    const d = canConfirmOutcomes(member, eventRow(), projectRow(), membership('manager'));
    expect(verdict(d)).toBe('ok');
  });

  it.each([ROLES.ADMIN, ROLES.SUPER_ADMIN])('lets %s confirm without being a member', (role) => {
    expect(verdict(canConfirmOutcomes(principal(role), eventRow(), projectRow(), null))).toBe('ok');
  });

  it('refuses another guest of the event with NOT_MANAGER', () => {
    const guestEvent = eventRow({ isParticipant: true });
    expect(
      verdict(canConfirmOutcomes(member, guestEvent, projectRow(), membership('member'))),
    ).toBe('NOT_MANAGER');
  });

  it('hides an event the principal may not see', () => {
    expect(verdict(canConfirmOutcomes(member, eventRow(), projectRow(), null))).toBe('NOT_VISIBLE');
  });

  it('asks for a project first on a personal event', () => {
    const personal = mine({ projectId: null });
    expect(verdict(canConfirmOutcomes(member, personal, null, null))).toBe('EVENT_NO_PROJECT');
    expect(verdict(canConfirmOutcomes(principal(ROLES.ADMIN), personal, null, null))).toBe(
      'EVENT_NO_PROJECT',
    );
  });

  it('refuses while the project is in the Trash', () => {
    const trashed = projectRow({ deletedAt: NOW });
    expect(verdict(canConfirmOutcomes(member, mine(), trashed, membership('member')))).toBe(
      'PROJECT_IN_TRASH',
    );
    const frozen = mine({ projectDeletedAt: NOW });
    expect(verdict(canConfirmOutcomes(member, frozen, trashed, membership('member')))).toBe(
      'PROJECT_IN_TRASH',
    );
  });

  it('follows the closed-project rule of task creation', () => {
    const closed = projectRow({ status: 'completed' });
    const m = membership('member');
    expect(verdict(canConfirmOutcomes(member, mine(), closed, m))).toBe('ok');
    const strict = { ...ACCESS_RULES, PROJECT_CLOSED_ALLOWS_TASK_WRITES: false };
    expect(verdict(canConfirmOutcomes(member, mine(), closed, m, strict))).toBe('WRONG_STATE');
  });

  it('refuses a cancelled event and an event in the Trash with WRONG_STATE', () => {
    const m = membership('member');
    expect(verdict(canConfirmOutcomes(member, mine({ canceledAt: NOW }), projectRow(), m))).toBe(
      'WRONG_STATE',
    );
    expect(verdict(canConfirmOutcomes(member, mine({ deletedAt: NOW }), projectRow(), m))).toBe(
      'WRONG_STATE',
    );
  });
});

describe('canExtractOutcomes', () => {
  it('lets a guest who may write the minutes extract on a project event', () => {
    const guestEvent = eventRow({ isParticipant: true });
    expect(
      verdict(canExtractOutcomes(member, guestEvent, projectRow(), membership('member'))),
    ).toBe('ok');
  });

  it('asks for a project first on a personal event', () => {
    expect(verdict(canExtractOutcomes(member, mine({ projectId: null }), null, null))).toBe(
      'EVENT_NO_PROJECT',
    );
  });

  it('refuses someone who may not write the minutes', () => {
    expect(
      verdict(canExtractOutcomes(member, eventRow(), projectRow(), membership('member'))),
    ).toBe('NOT_MEMBER');
  });

  it('refuses a guest re-running it over open drafts with NOT_MANAGER', () => {
    const guestEvent = eventRow({ isParticipant: true });
    const d = canExtractOutcomes(member, guestEvent, projectRow(), membership('member'), true);
    expect(verdict(d)).toBe('NOT_MANAGER');
  });

  it('lets the creator who may confirm re-run it over open drafts', () => {
    expect(
      verdict(canExtractOutcomes(member, mine(), projectRow(), membership('member'), true)),
    ).toBe('ok');
  });
});
