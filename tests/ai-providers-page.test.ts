/** Contract for /dev/ai: registered in the five places a /dev page needs, guarded, titled, and its badge logic. */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONSOLE_PAGE_COUNT, CONSOLE_PAGES } from '../app/lib/console-pages';
import routes from '../app/routes';
import { NAV } from '../app/routes/super/layout';
import { aiBadgeAlert } from '../server/ai/ai.badge';

const read = (rel: string) => readFileSync(join(import.meta.dir, '..', rel), 'utf8');

describe('/dev/ai registration', () => {
  test('is a child of the super layout', () => {
    const layout = (routes as Array<{ file: string; children?: Array<{ path?: string }> }>).find(
      (r) => r.file === 'routes/super/layout.tsx',
    );
    expect(layout?.children?.map((c) => c.path)).toContain('dev/ai');
  });

  test('is in the sidebar, quick links and page catalog', () => {
    expect(NAV.flatMap((g) => g.items).find((i) => i.to === '/dev/ai')?.label).toBe('AI Providers');
    expect(read('app/components/overview/QuickLinks.tsx')).toContain("to: '/dev/ai'");
    expect(CONSOLE_PAGES).toContain('AI Providers');
    expect(CONSOLE_PAGES.length).toBe(CONSOLE_PAGE_COUNT);
  });

  test('guards its own loader and titles itself', () => {
    const source = read('app/routes/super/ai.tsx');
    expect(source).toMatch(/requireRole\(request, ROLES\.SUPER_ADMIN\)/);
    expect(source).toContain("title: 'AI Providers — Simple PM'");
  });

  test('labels its audit actions', () => {
    const audit = read('app/lib/audit-api.ts');
    for (const a of ['ai_provider.update', 'ai_provider.delete', 'ai_provider.test']) {
      expect(audit).toContain(`'${a}'`);
    }
  });
});

describe('aiBadgeAlert', () => {
  test('is silent when nothing is wrong, also with saved slots', () => {
    expect(aiBadgeAlert({ slots: 0, failedTests: 0, masterKeyMissing: false })).toBeNull();
    expect(aiBadgeAlert({ slots: 3, failedTests: 0, masterKeyMissing: false })).toBeNull();
  });

  test('alerts on a failed test and on slots without a master key', () => {
    expect(aiBadgeAlert({ slots: 2, failedTests: 2, masterKeyMissing: false })?.value).toBe(2);
    const missing = aiBadgeAlert({ slots: 1, failedTests: 0, masterKeyMissing: true });
    expect(missing?.value).toBe(1);
    expect(missing?.tooltip).toContain('SIMPLE_PM_AI_MASTER_KEY');
  });
});
