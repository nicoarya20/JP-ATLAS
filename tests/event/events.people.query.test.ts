/** Guest candidates of the event form (H-D3h): the Team list's visibility, open to a Member, self left out. */
import { afterAll, afterEach, describe, expect, it } from 'bun:test';
import { eventGuestCandidates } from '../../server/event/events.people.query';
import { toPrincipal } from '../../server/project/membership.query';
import { createCleaner } from '../support/cleanup';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'evpeople' });
afterEach(() => cleaner.flushTest());
afterAll(() => cleaner.flushAll());

const principal = (u: TestUser) => toPrincipal({ user: u, role: u.role });
/** A name unique to this test, so other rows in the shared test DB never match the search. */
const unique = () => `Tamu${crypto.randomUUID().slice(0, 8)}`;
const ids = (r: Awaited<ReturnType<typeof eventGuestCandidates>>) =>
  r.ok ? r.items.map((p) => p.id) : r.code;

describe('eventGuestCandidates', () => {
  it('lets a Member search without projectId and finds only people who share a project', async () => {
    const name = unique();
    const lead = await f.user({ role: 'project_manager', name: `${name} Pengelola` });
    const member = await f.user({ name: `${name} Saya` });
    const mate = await f.user({ name: `${name} Rekan` });
    const stranger = await f.user({ name: `${name} Asing` });
    await f.project({
      lead,
      members: [
        [member, 'member'],
        [mate, 'member'],
      ],
    });
    await f.project({
      lead: await f.user({ role: 'project_manager' }),
      members: [[stranger, 'member']],
    });

    const r = await eventGuestCandidates(principal(member), { q: name });
    // A-Z by name, the caller left out (the server adds the creator as a guest anyway).
    expect(ids(r)).toEqual([lead.id, mate.id]);
  });

  it('with projectId offers that project`s own people, not the ones outside it', async () => {
    const name = unique();
    const lead = await f.user({ role: 'project_manager', name: `${name} A` });
    const member = await f.user({ name: `${name} B` });
    const inside = await f.user({ name: `${name} C` });
    const elsewhere = await f.user({ name: `${name} D` });
    const prj = await f.project({
      lead,
      members: [
        [member, 'member'],
        [inside, 'member'],
      ],
    });
    await f.project({
      lead,
      members: [
        [member, 'member'],
        [elsewhere, 'member'],
      ],
    });

    const r = await eventGuestCandidates(principal(member), { q: name, projectId: prj.id });
    expect(ids(r)).toEqual([lead.id, inside.id]);
  });

  it('answers NOT_FOUND for a project the caller cannot see, and nothing for a member of none', async () => {
    const prj = await f.project({ lead: await f.user({ role: 'project_manager' }) });
    const outsider = await f.user();
    expect(await eventGuestCandidates(principal(outsider), { projectId: prj.id })).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    expect(await eventGuestCandidates(principal(outsider), {})).toEqual({ ok: true, items: [] });
  });

  it('returns names and job titles only and leaves out inactive accounts', async () => {
    const name = unique();
    const lead = await f.user({ role: 'project_manager', name: `${name} Aktif` });
    const pending = await f.user({ name: `${name} Menunggu`, status: 'pending' });
    const banned = await f.user({ name: `${name} Diblokir`, banned: true });
    const member = await f.user({ name: `${name} Saya` });
    await f.project({
      lead,
      members: [
        [member, 'member'],
        [pending, 'member'],
        [banned, 'member'],
      ],
    });
    const r = await eventGuestCandidates(principal(member), { q: name });
    expect(r).toEqual({
      ok: true,
      items: [{ id: lead.id, name: `${name} Aktif`, jobTitle: null, image: null }],
    });
  });
});
