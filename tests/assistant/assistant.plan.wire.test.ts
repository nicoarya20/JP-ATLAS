import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { callOpenAiTool } from '../../server/ai/adapters/openai.adapter';
import { foldToolCall } from '../../server/ai/ai.system-fold';
import { buildPlanCall } from '../../server/assistant/assistant.plan';
import type { AssistantContext } from '../../server/assistant/assistant.prompt';

const CONTEXT: AssistantContext = {
  today: '2026-12-04',
  dateLabel: 'Jumat, 4 Desember 2026',
  timeZone: 'Asia/Jakarta', // test-only
  userName: 'Budi',
  userId: 'u-1',
};
const CFG = {
  apiKey: 'test-only-key', // test-only
  baseUrl: 'https://gateway.test/v1', // test-only
  model: 'm',
  maxTokens: 100,
  timeoutMs: 5000,
  auth: 'bearer',
} as never;

let spy: ReturnType<typeof spyOn> | null = null;
afterEach(() => spy?.mockRestore());

describe('plan call on the wire', () => {
  it('keeps the descriptions and the context when the system prompt is folded into the user message', () => {
    const plain = buildPlanCall('tugas saya minggu ini', CONTEXT);
    const folded = foldToolCall(plain);
    const user = String(folded.user);
    expect(folded.system).toBe('');
    expect(user).toContain('KONTEKS:');
    expect(user).toContain('2026-12-04');
    expect(user).toContain('due="week"');
    expect(user).toContain('tugas saya minggu ini');
    expect(folded.tool).toEqual(plain.tool);
  });

  it('sends the OpenAI function with a nested calls/args schema carrying the due enum', async () => {
    let body: Record<string, unknown> = {};
    spy = spyOn(globalThis, 'fetch').mockImplementation((async (
      _u: unknown,
      init?: RequestInit,
    ) => {
      body = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: 'tool_calls',
              message: {
                tool_calls: [{ function: { name: 'plan_data_tools', arguments: '{"calls":[]}' } }],
              },
            },
          ],
        }),
      );
    }) as never);
    const out = await callOpenAiTool(CFG, buildPlanCall('tugas saya minggu ini', CONTEXT));
    expect(out).toEqual({ calls: [] });
    const messages = body.messages as { role: string; content: string }[];
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toContain('2026-12-04');
    const fn = (body.tools as { function: { name: string; parameters: unknown } }[])[0]
      ?.function as { name: string; parameters: unknown };
    expect(fn.name).toBe('plan_data_tools');
    const items = (
      fn.parameters as {
        properties: { calls: { items: { properties: { args: { properties: object } } } } };
      }
    ).properties.calls.items;
    const args = items.properties.args.properties as Record<string, { enum?: string[] }>;
    expect(args.due?.enum).toContain('week');
    expect(Object.keys(args)).not.toContain('projectId');
  });
});
