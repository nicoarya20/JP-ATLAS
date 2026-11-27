/** Loader of /app/projects/new: who may create, and whether "Ceritakan proyeknya" is offered (QC-05). */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { loader } from '../app/routes/app/project-new';
import { installAuthSpies } from './support/auth';
import { createCleaner } from './support/cleanup';
import { createUserFactory, type TestUser } from './support/factory.user';

const cleaner = createCleaner();
const f = createUserFactory(cleaner, { tag: 'pnew' });
afterAll(() => cleaner.flushAll());
const spies = installAuthSpies();

type Loaded = Awaited<ReturnType<typeof loader>>;
type Allowed = Extract<Loaded, { allowed: true }>;

async function load(actor: TestUser) {
  spies.as(actor);
  const request = new Request('http://x/app/projects/new');
  return loader({ request, params: {}, context: {} } as Parameters<typeof loader>[0]);
}

function allowed(res: Loaded): Allowed {
  if (!('allowed' in res) || !res.allowed) throw new Error('expected the chooser');
  return res;
}

let pm: TestUser;
let member: TestUser;
beforeAll(async () => {
  [pm, member] = await Promise.all([f.user({ role: 'project_manager' }), f.user()]);
});

describe('project-new loader', () => {
  it('answers 403 to a Member, who may not create projects', async () => {
    const res = (await load(member)) as {
      data?: { allowed?: boolean };
      init?: { status?: number };
    };
    expect(res.data?.allowed).toBe(false);
    expect(res.init?.status).toBe(403);
  });

  it('gives a PM the creator and the server-side today', async () => {
    const res = allowed(await load(pm));
    expect(res.creator.id).toBe(pm.id);
    expect(res.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('project-new loader: Ceritakan proyeknya availability', () => {
  const KEY = 'SIMPLE_PM_AI';
  const before = process.env[KEY];
  afterEach(() => {
    if (before === undefined) delete process.env[KEY];
    else process.env[KEY] = before;
  });

  it('offers the story way only when a provider key is configured', async () => {
    process.env[KEY] = 'sk-test-not-a-real-key'; // test-only
    expect(allowed(await load(pm)).aiEnabled).toBe(true);
    process.env[KEY] = '   '; // an empty value counts as unset
    expect(allowed(await load(pm)).aiEnabled).toBe(false);
    delete process.env[KEY];
    expect(allowed(await load(pm)).aiEnabled).toBe(false);
  });
});
