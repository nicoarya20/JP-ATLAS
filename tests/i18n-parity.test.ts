/** Every i18n namespace has the same shape in Indonesian and English, and English really is English. */
import { describe, expect, test } from 'bun:test';
import { GLOSSARY } from '../app/i18n/glossary';
import { NAMESPACES } from '../app/i18n/registry';
import { PROJECTS_SAME_IN_BOTH } from './support/i18n-same.projects';

type Leaf = string | ((...args: never[]) => string);

/** Flattens a dictionary into `path -> leaf`. */
function flatten(node: unknown, prefix = ''): Map<string, Leaf> {
  const out = new Map<string, Leaf>();
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string' || typeof value === 'function') out.set(path, value as Leaf);
    else for (const [p, v] of flatten(value, path)) out.set(p, v);
  }
  return out;
}

/** Keys whose English text is legitimately the same as the Indonesian (brand, proper noun, loan word). */
const SAME_IN_BOTH = new Set([
  'account.textSizeLabels.normal',
  'account.language.label',
  'account.language.en',
  'account.language.id',
  'account.profileForm.email',
  'shell.nav.groupMenu',
  'common.frame.roleTooltip',
  'common.device.desktop',
  'common.device.mobile',
  'common.device.tablet',
  'common.device.bot',
  'common.taskKind.issue',
  'tasks.list.colStatus',
  'tasks.list.groupCount',
  'tasks.list.taskNumber',
  'taskBody.checklist.progress',
  'taskBody.timeline.by',
  'taskBody.comment.counter',
  'taskViews.view.kanban',
  'taskViews.view.gantt',
  'taskViews.kanban.steps',
  'taskViews.gantt.range',
  ...PROJECTS_SAME_IN_BOTH,
  'apiKeys.menu.edit',
  'apiKeys.usage.errorsHint',
  'apiKeys.form.rateSuffix',
  'apiKeys.rateLimit.line',
  'apiKeys.table.status',
  'apiKeys.drawer.statusField',
  'apiKeys.drawer.rateLimit',
  'apiKeys.drawer.request',
  'apiKeys.usage.total',
  'apiKeys.drawer.edit',
  'events.detail.agenda',
  'eventForm.form.agenda',
  'eventOutcomes.outcomes.taskRef',
  'events.format.online',
  'team.profile.email',
  'security.history.methods.email',
  'security.history.methods.google',
  'security.history.methods.social',
  'eventForm.form.meetingUrlPlaceholder',
]);

/** Sample arguments so a function leaf can be rendered and compared. */
const sample = (fn: (...args: never[]) => string) => (fn as (...args: unknown[]) => string)('x', 2);

describe.each(Object.entries(NAMESPACES))('i18n namespace %s', (name, dicts) => {
  const id = flatten(dicts.id);
  const en = flatten(dicts.en);

  test('has the same keys in both languages', () => {
    expect([...en.keys()].sort()).toEqual([...id.keys()].sort());
  });

  test('has no empty strings', () => {
    for (const [lang, map] of [
      ['id', id],
      ['en', en],
    ] as const) {
      for (const [path, leaf] of map) {
        const text = typeof leaf === 'function' ? sample(leaf) : leaf;
        expect(text.trim(), `${name}.${path} (${lang}) is empty`).not.toBe('');
      }
    }
  });

  test('keeps function arity equal', () => {
    for (const [path, leaf] of id) {
      const other = en.get(path);
      expect(typeof other, `${name}.${path} kind`).toBe(typeof leaf);
      if (typeof leaf === 'function' && typeof other === 'function') {
        expect(other.length, `${name}.${path} arity`).toBe(leaf.length);
      }
    }
  });

  test('English differs from Indonesian unless allow-listed', () => {
    for (const [path, leaf] of id) {
      if (SAME_IN_BOTH.has(`${name}.${path}`)) continue;
      const other = en.get(path) as Leaf;
      const a = typeof leaf === 'function' ? sample(leaf) : leaf;
      const b = typeof other === 'function' ? sample(other) : other;
      expect(b, `${name}.${path} is untranslated`).not.toBe(a);
    }
  });
});

describe('glossary', () => {
  const allEnglish = Object.entries(NAMESPACES).flatMap(([name, d]) =>
    [...flatten(d.en)].map(([path, leaf]) => ({
      key: `${name}.${path}`,
      text: typeof leaf === 'function' ? sample(leaf) : leaf,
    })),
  );

  test.each(Object.entries(GLOSSARY))(
    'English never uses a forbidden synonym for %s',
    (_k, term) => {
      for (const bad of term.avoidEn) {
        const hit = allEnglish.find((e) => new RegExp(`\\b${bad}\\b`, 'i').test(e.text));
        expect(hit?.key, `"${bad}" found; use "${term.en}"`).toBeUndefined();
      }
    },
  );

  test('menu terms are the agreed pairs', () => {
    expect(NAMESPACES.shell.id.nav.inbox.label).toBe(GLOSSARY.inbox.id);
    expect(NAMESPACES.shell.en.nav.inbox.label).toBe(GLOSSARY.inbox.en);
    expect(NAMESPACES.shell.id.nav.events.label).toBe('Acara');
    expect(NAMESPACES.shell.en.nav.events.label).toBe('Events');
    expect(NAMESPACES.shell.en.nav.home.label).toBe(GLOSSARY.home.en);
    expect(NAMESPACES.shell.en.userMenu.signOut).toBe(GLOSSARY.signOut.en);
    expect(NAMESPACES.account.en.notifications.on).toBe(GLOSSARY.on.en);
    expect(NAMESPACES.account.en.notifications.off).toBe(GLOSSARY.off.en);
  });
});
