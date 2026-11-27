/** Event form reminders (DOM, G-08): a team default Admin picked is a real box the creator can untick. */
import '../support/dom-env';
import { beforeAll, describe, expect, test } from 'bun:test';
import { useForm } from '@mantine/form';
import { EventFormDetails } from '../../app/components/events/EventFormDetails';
import { type EventFormValues, newEventValues } from '../../app/lib/event-form';
import { EVENT_FORM_COPY as COPY } from '../../app/lib/event-form.copy';
import { fireEvent, renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();
// The agenda's autosize textarea listens to `document.fonts`, which happy-dom does not provide.
beforeAll(() => {
  if (!document.fonts)
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { addEventListener() {}, removeEventListener() {}, ready: Promise.resolve() },
    });
});

const TODAY = '2026-10-20'; // test-only
let current: EventFormValues | null = null;

function Harness({ reminders }: { reminders: number[] }) {
  const form = useForm<EventFormValues>({ initialValues: newEventValues(TODAY, reminders) });
  current = form.values;
  return <EventFormDetails form={form} projects={[]} />;
}

async function setup(reminders: number[]) {
  const view = await renderDom(<Harness reminders={reminders} />, { path: '/app/events/new' });
  const box = (minutes: number) =>
    view.screen.getByRole('checkbox', { name: COPY.reminderLabel(minutes) }) as HTMLInputElement;
  return { ...view, box };
}

describe('EventFormDetails reminders', () => {
  test('a team default of one hour is ticked next to the built-in pair', async () => {
    const { box } = await setup([60]);
    expect(box(60).checked).toBe(true);
    expect(box(1440).checked).toBe(false);
    expect(box(30).checked).toBe(false);
  });

  test('unticking the team default keeps its box, so it can be ticked again', async () => {
    const { box } = await setup([60]);
    fireEvent.click(box(60));
    await settle();
    expect(box(60).checked).toBe(false);
    expect(current?.reminders).toEqual([]);
    fireEvent.click(box(60));
    fireEvent.click(box(1440));
    await settle();
    expect([...(current?.reminders ?? [])].sort((a, b) => b - a)).toEqual([1440, 60]);
  });
});
