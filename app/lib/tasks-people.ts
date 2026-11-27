/**
 * Client of `GET /api/app/tasks/people` (T-06): the Orang filter searches the members of the
 * projects the viewer may see on the server, so a Member finds teammates and a large team is
 * searched instead of cut at the first 50.
 */
import type { TaskPerson } from '@server/task/task-people.query';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { client } from './eden';
import { unwrapTask } from './tasks-api';

export type { TaskPerson };
/** One option of the Orang select. */
export type PersonOption = { value: string; label: string };

export const taskPeopleKey = (q: string) => ['tasks', 'people', q] as const;

export async function fetchTaskPeople(q: string): Promise<TaskPerson[]> {
  return unwrapTask(await client.api.app.tasks.people.get({ query: { q } })).items;
}

/** People whose name holds `q`; nothing is asked while `q` is empty (the loader's list is shown). */
export function useTaskPeople(q: string) {
  return useQuery({
    queryKey: taskPeopleKey(q),
    queryFn: () => fetchTaskPeople(q),
    enabled: q !== '',
    // The previous answer stays while the next one loads, so the list does not blink empty per key.
    placeholderData: keepPreviousData,
  });
}

/**
 * The people options to show: the search answer while one is typed, else the loader's list; the
 * chosen person is always kept, so the filter never looks empty while it narrows the list.
 */
export function personOptions(
  initial: readonly PersonOption[],
  found: readonly TaskPerson[] | null,
  chosen: PersonOption | null,
): PersonOption[] {
  const base = found ? found.map((p) => ({ value: p.id, label: p.name })) : [...initial];
  if (chosen && !base.some((o) => o.value === chosen.value)) base.push(chosen);
  return base;
}
