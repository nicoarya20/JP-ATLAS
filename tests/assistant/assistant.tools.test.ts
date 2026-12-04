import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { Principal } from '../../server/access/types';
import {
  parseToolCall,
  runAssistantTools,
  TOOL_ROWS_MAX,
} from '../../server/assistant/assistant.tools';
import { createCleaner } from '../support/cleanup';
import { ATLAS_NOW } from '../support/clock';
import type { TestProject } from '../support/factory.project';
import { createFactory } from '../support/factory.task';
import type { TestUser } from '../support/factory.user';

const cleaner = createCleaner();
const f = createFactory(cleaner, { tag: 'astool' });
afterAll(() => cleaner.flushAll());

const principal = (u: TestUser): Principal => ({ id: u.id, appRole: u.role, impersonating: false });

const TASK_TITLE = 'zebrafish-migrasi'; // test-only
const BULK_TITLE = 'quokka-bulk'; // test-only
let lead: TestUser;
let outsider: TestUser;
let project: TestProject;

beforeAll(async () => {
  await cleaner.shared(async () => {
    lead = await f.user({ role: 'member' });
    outsider = await f.user({ role: 'member' });
    project = await f.project({ lead });
    await f.task({ project, creator: lead, assignee: lead, title: TASK_TITLE });
    for (let i = 0; i < TOOL_ROWS_MAX + 5; i++) {
      await f.task({ project, creator: lead, assignee: lead, title: `${BULK_TITLE}-${i}` });
    }
  });
});

const search = (u: TestUser, q: string) =>
  runAssistantTools(principal(u), [{ name: 'search_tasks', args: { q } }], ATLAS_NOW);

describe('assistant tools', () => {
  it('lets a member find the project tasks, with number facts', async () => {
    const run = await search(lead, TASK_TITLE);
    expect(run.sets[0]?.rows).toHaveLength(1);
    const fact = run.facts.find((x) => x.label === TASK_TITLE);
    expect(fact?.kind).toBe('task');
    expect(typeof fact?.number).toBe('number');
  });

  it('shows a non-member none of the project tasks', async () => {
    const run = await search(outsider, TASK_TITLE);
    expect(run.sets[0]?.rows).toEqual([]);
    expect(run.facts).toEqual([]);
  });

  it('summarizes a project for a member and hides it from a non-member', async () => {
    const call = { name: 'project_summary', args: { projectId: project.id } } as const;
    const mine = await runAssistantTools(principal(lead), [call], ATLAS_NOW);
    expect(mine.sets[0]?.rows[0]?.id).toBe(project.id);
    expect(mine.facts).toEqual([{ kind: 'project', id: project.id, label: project.name }]);
    const theirs = await runAssistantTools(principal(outsider), [call], ATLAS_NOW);
    expect(theirs.sets[0]?.rows).toEqual([]);
    expect(theirs.facts).toEqual([]);
  });

  it('caps the rows of one tool', async () => {
    const run = await search(lead, BULK_TITLE);
    expect(run.sets[0]?.rows).toHaveLength(TOOL_ROWS_MAX);
    expect(run.facts.length).toBeLessThanOrEqual(2 * TOOL_ROWS_MAX);
  });

  it('lists my tasks and answers inbox counts and events without failing', async () => {
    const run = await runAssistantTools(
      principal(lead),
      [
        { name: 'my_tasks', args: { status: ['todo'] } },
        { name: 'my_inbox', args: {} },
        { name: 'events_this_week', args: {} },
      ],
      ATLAS_NOW,
    );
    expect(run.errors).toEqual([]);
    expect(run.sets.map((s) => s.tool)).toEqual(['my_tasks', 'my_inbox', 'events_this_week']);
    expect(Object.keys(run.sets[1]?.rows[0] ?? {}).sort()).toEqual(['action', 'infoUnread']);
  });

  it('records a failing tool instead of throwing', async () => {
    const run = await runAssistantTools(
      { id: 'x', appRole: 'member', impersonating: false },
      [{ name: 'search_tasks', args: { q: 'a' } }],
      new Date('invalid'),
    );
    expect(run.errors).toHaveLength(1);
    expect(run.errors[0]?.tool).toBe('search_tasks');
  });
});

describe('parseToolCall', () => {
  it('rejects unknown tools and unknown or bad args', () => {
    expect(parseToolCall({ name: 'drop_tables', args: {} })).toBeNull();
    expect(parseToolCall({ name: 'search_tasks', args: { q: 'a', extra: 1 } })).toEqual({
      name: 'search_tasks',
      args: { q: 'a' },
    });
    expect(parseToolCall({ name: 'search_tasks', args: { q: '' } })).toBeNull();
    expect(parseToolCall({ name: 'my_tasks', args: { status: ['bogus'] } })).toBeNull();
    expect(parseToolCall({ name: 'my_inbox', args: { x: 1 } })).toEqual({
      name: 'my_inbox',
      args: {},
    });
    expect(parseToolCall('nope')).toBeNull();
  });

  it('accepts valid calls', () => {
    expect(parseToolCall({ name: 'my_tasks', args: { status: ['todo'], due: 'today' } })).toEqual({
      name: 'my_tasks',
      args: { status: ['todo'], due: 'today' },
    });
    expect(parseToolCall({ name: 'events_this_week' })).toEqual({
      name: 'events_this_week',
      args: {},
    });
  });
});
