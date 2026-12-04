/** Assistant MessageList (DOM): a saved answer shows its links as anchors, a saved user message none. */
import '../support/dom-env';
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { MessageList } from '../../app/components/assistant/MessageList';
import type { ChatState } from '../../app/components/assistant/use-assistant-chat';
import { renderDom, settle, setupDomFile } from '../support/dom-render';

setupDomFile();

const IDLE: ChatState = {
  pendingUser: null,
  streamText: '',
  links: [],
  streaming: false,
  stopped: false,
  error: null,
};
const TITLE = 'PM menagih teks'; // test-only

const page = {
  items: [
    {
      id: 'm1',
      role: 'user',
      content: 'tugas saya?',
      status: 'ok',
      createdAt: '2026-12-04T01:00:00Z',
    },
    {
      id: 'm2',
      role: 'assistant',
      content: `Kamu punya ${TITLE}.`,
      status: 'ok',
      createdAt: '2026-12-04T01:00:01Z',
      links: [{ kind: 'task', id: 't1', label: TITLE, href: '/app/tasks/7' }],
    },
  ],
  nextCursor: null,
};

afterEach(() => spyOn(globalThis, 'fetch').mockRestore());

describe('MessageList saved messages', () => {
  test('renders the links stored with an answer after the conversation reloads', async () => {
    spyOn(globalThis, 'fetch').mockImplementation((async () =>
      Response.json(page)) as unknown as typeof fetch);
    const { screen } = await renderDom(
      <MessageList conversationId="c1" enabled chat={IDLE} onNavigate={() => {}} />,
    );
    await settle();
    const anchors = screen.getAllByRole('link');
    expect(anchors).toHaveLength(1);
    expect(anchors[0]?.getAttribute('href')).toBe('/app/tasks/7');
    expect(anchors[0]?.textContent).toContain(TITLE);
  });
});
