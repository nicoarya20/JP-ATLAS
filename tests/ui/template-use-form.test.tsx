/** "Pakai template" form (QC-07): Tenggat suggested from the template's plan, a visible default priority. */
import { describe, expect, it } from 'bun:test';
import { MantineProvider } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DEFAULT_TEMPLATE_PRIORITY,
  TemplateUseForm,
} from '../../app/components/projects/create/TemplateUseForm';
import { TEMPLATE_COPY } from '../../app/components/projects/create/template-create.copy';
import {
  dueBeforeStart,
  suggestedDue,
  templateSpanDays,
} from '../../app/components/projects/create/template-due';
import { PRIORITY_LABELS } from '../../app/lib/pm-labels';
import {
  type TemplateDetail,
  type TemplateListItem,
  templateKeys,
} from '../../app/lib/project-templates-api';

const TODAY = '2030-03-01'; // test-only
const ITEM: TemplateListItem = {
  id: 'tpl-1',
  name: 'Renovasi',
  description: null,
  source: 'project',
  createdAt: '2030-01-01T00:00:00.000Z',
  phaseCount: 2,
  taskCount: 2,
}; // test-only
const task = (dueOffsetDays: number | null) => ({
  id: `t-${dueOffsetDays}`,
  title: 'Tugas',
  description: null,
  priority: null,
  kindName: null,
  dueOffsetDays,
}); // test-only
const FIRST_PHASE: TemplateDetail['phases'][number] = {
  id: 'ph-1',
  name: 'Persiapan',
  description: null,
  startOffsetDays: 0,
  endOffsetDays: 7,
  tasks: [task(3)],
}; // test-only
const DETAIL: TemplateDetail = {
  ...ITEM,
  phases: [
    FIRST_PHASE,
    {
      id: 'ph-2',
      name: 'Pelaksanaan',
      description: null,
      startOffsetDays: 8,
      endOffsetDays: 20,
      tasks: [],
    },
  ],
  looseTasks: [task(12)],
}; // test-only

function render(detail?: TemplateDetail): string {
  const client = new QueryClient();
  if (detail) client.setQueryData(templateKeys.detail(ITEM.id), detail);
  return renderToStaticMarkup(
    <MantineProvider>
      <DatesProvider settings={{}}>
        <QueryClientProvider client={client}>
          <TemplateUseForm
            template={ITEM}
            today={TODAY}
            creator={{ id: 'u-1', name: 'Dodi' }}
            submitting={false}
            onSubmit={() => undefined}
            onCancel={() => undefined}
          />
        </QueryClientProvider>
      </DatesProvider>
    </MantineProvider>,
  );
}

describe('templateSpanDays', () => {
  it('is the last day any phase or task of the template reaches', () => {
    expect(templateSpanDays(DETAIL)).toBe(20);
    expect(templateSpanDays({ phases: [], looseTasks: [task(4), task(null), task(9)] })).toBe(9);
  });

  it('is null when the template has no dated item, or is not loaded yet', () => {
    expect(templateSpanDays(undefined)).toBeNull();
    expect(templateSpanDays({ phases: [], looseTasks: [] })).toBeNull();
    expect(
      templateSpanDays({
        phases: [{ ...FIRST_PHASE, startOffsetDays: null, endOffsetDays: null, tasks: [] }],
        looseTasks: [task(null)],
      }),
    ).toBeNull();
  });
});

describe('suggestedDue / dueBeforeStart', () => {
  it('adds the span to the start date across month ends', () => {
    expect(suggestedDue('2030-03-01', 20)).toBe('2030-03-21');
    expect(suggestedDue('2030-01-25', 10)).toBe('2030-02-04');
    expect(suggestedDue('2030-03-01', 0)).toBe('2030-03-01');
  });

  it('suggests nothing without a start date or a span', () => {
    expect(suggestedDue(null, 20)).toBeNull();
    expect(suggestedDue('2030-03-01', null)).toBeNull();
  });

  it('flags only a due date strictly before the start', () => {
    expect(dueBeforeStart('2030-03-10', '2030-03-09')).toBe(true);
    expect(dueBeforeStart('2030-03-10', '2030-03-10')).toBe(false);
    expect(dueBeforeStart('2030-03-10', null)).toBe(false);
    expect(dueBeforeStart(null, '2030-03-09')).toBe(false);
  });
});

describe('TemplateUseForm', () => {
  it('has a Tenggat field filled from the template plan, saying where it came from', () => {
    const html = render(DETAIL);
    expect(html).toContain(TEMPLATE_COPY.dueDateLabel);
    expect(html).toContain(TEMPLATE_COPY.dueDateSuggested(20));
    // Start 1 March + 20 days; DateInput shows the date in the "D MMMM YYYY" format.
    expect(html).toMatch(/value="21 [A-Za-z]+ 2030"/);
  });

  it('leaves Tenggat empty and optional when the template has no dated item', () => {
    const html = render({ ...DETAIL, phases: [], looseTasks: [] });
    expect(html).toContain(TEMPLATE_COPY.dueDateLabel);
    expect(html).toContain(TEMPLATE_COPY.dueDateHint);
    expect(html).not.toContain('value="21');
  });

  it('shows a default priority instead of a blank field', () => {
    expect(DEFAULT_TEMPLATE_PRIORITY).toBe('medium');
    const html = render(DETAIL);
    expect(html).toContain(TEMPLATE_COPY.priorityLabel);
    expect(html).toContain(`value="${PRIORITY_LABELS.medium.label}"`);
  });
});
