import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { saveProjectEdit } from '../app/components/projects/project-edit';
import {
  LABEL_LEAD,
  NOT_FOUND_TEXT,
  PROJECT_ERROR_MESSAGES,
} from '../app/components/projects/projects.copy';
import { ApiError } from '../app/lib/http';
import {
  changeProjectMemberRole,
  createProject,
  fetchProjectStats,
  projectErrorMessage,
  projectKeys,
  removeProjectMember,
  searchPeople,
  setProjectStatus,
  unwrap,
  withProjectMessage,
} from '../app/lib/projects-api';

const apiError = (status: number, code: string, message = 'Pesan server.') =>
  new ApiError({ status, code, message, requestId: 'req-1' });

let restoreFetch: (() => void) | null = null;
function stubFetch(res: Response) {
  const spy = spyOn(globalThis, 'fetch').mockImplementation(
    (async () => res) as unknown as typeof fetch,
  );
  restoreFetch = () => spy.mockRestore();
  return spy;
}
afterEach(() => {
  restoreFetch?.();
  restoreFetch = null;
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('project error code → Indonesian message', () => {
  it.each(Object.entries(PROJECT_ERROR_MESSAGES))('%s uses the project wording', (code, text) => {
    expect(projectErrorMessage(apiError(409, code))).toBe(text as string);
  });

  it('names the lead with LABEL_LEAD, never the old "Penanggung jawab"', () => {
    for (const code of ['LEAD_MUST_BE_MANAGER', 'IS_LEAD']) {
      const msg = projectErrorMessage(apiError(409, code));
      expect(msg).toContain(LABEL_LEAD);
      expect(msg).not.toContain('Penanggung jawab');
    }
  });

  it('keeps the server text for codes without a project wording', () => {
    expect(projectErrorMessage(apiError(409, 'STATE_CONFLICT', 'Sudah diubah.'))).toBe(
      'Sudah diubah.',
    );
  });

  it('shows the first field issue for a 422 validation error', () => {
    const err = new ApiError({
      status: 422,
      code: 'VALIDATION',
      message: 'Isian belum sesuai.',
      issues: [{ path: 'name', message: 'Nama proyek wajib diisi.' }],
    });
    expect(projectErrorMessage(err)).toBe('Periksa isian: Nama proyek wajib diisi.');
  });

  it('never leaks a server error detail on 5xx', () => {
    expect(projectErrorMessage(apiError(500, 'INTERNAL', 'stack trace'))).toContain('req-1');
    expect(projectErrorMessage(apiError(500, 'INTERNAL', 'stack trace'))).not.toContain('stack');
  });

  it('leaves non-API errors untouched', () => {
    const err = new Error('x');
    expect(withProjectMessage(err)).toBe(err);
  });
});

describe('unwrap (Eden result)', () => {
  it('returns the data of a successful call', () => {
    expect(unwrap({ data: { id: 'p1' }, error: null })).toEqual({ id: 'p1' });
  });

  it('throws an ApiError with the project wording for a 404', () => {
    const call = () =>
      unwrap({
        data: null,
        error: { status: 404, value: { error: 'Data tidak ada.', code: 'NOT_FOUND' } },
      });
    expect(call).toThrow(NOT_FOUND_TEXT);
    try {
      call();
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(404);
      expect((err as ApiError).code).toBe('NOT_FOUND');
    }
  });

  it('sends a 401 to the login handler', () => {
    let left = false;
    expect(() =>
      unwrap({ data: null, error: { status: 401, value: {} } }, () => {
        left = true;
      }),
    ).toThrow(ApiError);
    expect(left).toBe(true);
  });
});

describe('write wrappers (Eden)', () => {
  it('POSTs the create body through Eden and returns the project detail', async () => {
    const spy = stubFetch(json(201, { id: 'p9', name: 'Atlas' }));
    expect(await createProject({ name: 'Atlas', status: 'active', members: [] })).toEqual({
      id: 'p9',
      name: 'Atlas',
    } as Awaited<ReturnType<typeof createProject>>);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).pathname).toBe('/api/app/projects');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Atlas', status: 'active', members: [] });
  });

  it('maps a refused create to the project wording', async () => {
    stubFetch(json(403, { error: 'x', code: 'NOT_APP_ROLE', status: 403, requestId: 'r' }));
    const err = await createProject({ name: 'Atlas' }).catch((e: unknown) => e);
    expect((err as ApiError).message).toBe(PROJECT_ERROR_MESSAGES.NOT_APP_ROLE as string);
  });

  it('POSTs a status change to /:id/status', async () => {
    const spy = stubFetch(json(200, { id: 'p9', name: 'Atlas' }));
    await setProjectStatus('p9', 'on_hold');
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).pathname).toBe('/api/app/projects/p9/status');
    expect(JSON.parse(String(init.body))).toEqual({ status: 'on_hold' });
  });

  it('maps LAST_MANAGER on member removal to the project wording', async () => {
    stubFetch(json(409, { error: 'x', code: 'LAST_MANAGER', status: 409, requestId: 'r' }));
    const err = await removeProjectMember('p 1', 'u/1').catch((e: unknown) => e);
    expect((err as ApiError).message).toBe(PROJECT_ERROR_MESSAGES.LAST_MANAGER as string);
  });

  it('escapes ids in member URLs and returns the fresh member list', async () => {
    const spy = stubFetch(json(200, { items: [{ userId: 'u2' }] }));
    expect(await removeProjectMember('p 1', 'u/1')).toEqual([{ userId: 'u2' }] as Awaited<
      ReturnType<typeof removeProjectMember>
    >);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).pathname).toBe('/api/app/projects/p%201/members/u%2F1');
    expect(init.method).toBe('DELETE');
  });

  it('PATCHes a role change on the member URL', async () => {
    const spy = stubFetch(json(200, { items: [] }));
    await changeProjectMemberRole('p9', 'u1', 'viewer');
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).pathname).toBe('/api/app/projects/p9/members/u1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({ role: 'viewer' });
  });
});

describe('fetchProjectStats', () => {
  it('GETs /stats with the scope and returns the counts', async () => {
    const counts = { total: 4, active: 2, completed: 1, attention: 1 };
    const spy = stubFetch(json(200, counts));
    expect(await fetchProjectStats('all')).toEqual(counts);
    const [url] = spy.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).pathname).toBe('/api/app/projects/stats');
    expect(new URL(url).searchParams.get('scope')).toBe('all');
  });
});

describe('saveProjectEdit', () => {
  it('calls only the changed parts, in order: info, status, Lead', async () => {
    const spy = stubFetch(json(200, {}));
    // Each call needs its own body: a Response can be read only once.
    spy.mockImplementation((async () => json(200, { id: 'p9', name: 'Atlas' })) as never);
    await saveProjectEdit('p9', { patch: { name: 'Atlas' }, status: null, leadId: 'u2' });
    const calls = spy.mock.calls.map(([url, init]) => [
      (init as RequestInit).method,
      new URL(url as string).pathname,
    ]);
    expect(calls).toEqual([
      ['PATCH', '/api/app/projects/p9'],
      ['PUT', '/api/app/projects/p9/lead'],
    ]);
  });

  it('stops at the first refusal with the project wording', async () => {
    const spy = stubFetch(
      json(403, { error: 'x', code: 'NOT_MANAGER', status: 403, requestId: 'r' }),
    );
    const err = await saveProjectEdit('p9', { patch: null, status: 'active', leadId: 'u2' }).catch(
      (e: unknown) => e,
    );
    expect((err as ApiError).message).toBe(PROJECT_ERROR_MESSAGES.NOT_MANAGER as string);
    expect(spy.mock.calls.length).toBe(1);
  });
});

describe('searchPeople (Eden)', () => {
  it('sends q, projectId and limit and returns the items', async () => {
    const people = [{ id: 'u1', name: 'Rina', jobTitle: null, image: null }];
    const spy = stubFetch(json(200, { items: people }));
    expect(await searchPeople(' Rin ', { projectId: 'p9' })).toEqual(people);
    const url = new URL(spy.mock.calls[0]?.[0] as string);
    expect(url.pathname).toBe('/api/app/team/picker');
    expect(url.searchParams.get('q')).toBe('Rin');
    expect(url.searchParams.get('projectId')).toBe('p9');
    expect(url.searchParams.get('limit')).toBe('20');
  });

  it('leaves q out when the search is blank', async () => {
    const spy = stubFetch(json(200, { items: [] }));
    await searchPeople('  ');
    expect(new URL(spy.mock.calls[0]?.[0] as string).searchParams.has('q')).toBe(false);
  });
});

describe('projectKeys', () => {
  it('nests detail and members under one prefix so one invalidation refreshes all', () => {
    expect(projectKeys.detail('p1').slice(0, 1)).toEqual([...projectKeys.all]);
    expect(projectKeys.members('p1').slice(0, 3)).toEqual([...projectKeys.detail('p1')]);
  });
});
