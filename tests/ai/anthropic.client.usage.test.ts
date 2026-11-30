/** Token usage of one provider call (H-C14): reported through `onUsage`, also for a cut-off answer. */
import { describe, expect, it } from 'bun:test';
import { envAiConfig } from '../../server/ai/ai.config';
import { AiUnavailableError, type AiUsage, callTool } from '../../server/ai/anthropic.client';
import { installProviderStub, jsonResponse, TOOL_NAME, toolUse } from '../support/ai';

const CFG = envAiConfig({ SIMPLE_PM_AI: 'test-key-not-real' }); // test-only
if (!CFG) throw new Error('test config must have a key');
const CALL = {
  system: 'SYS',
  user: 'cerita',
  tool: { name: TOOL_NAME, description: 'd', input_schema: { type: 'object' } },
};
const USAGE = { input_tokens: 812, output_tokens: 96 }; // test-only

const provider = installProviderStub();

/** Runs one call and returns what `onUsage` heard (none = undefined). */
async function heard(run: (onUsage: (u: AiUsage) => void) => Promise<unknown>) {
  const seen: AiUsage[] = [];
  try {
    await run((u) => seen.push(u));
  } catch (e) {
    if (!(e instanceof AiUnavailableError)) throw e;
  }
  return seen;
}

describe('callTool usage', () => {
  it('hands the billed tokens to onUsage and still returns the tool input', async () => {
    provider.on(() => jsonResponse({ ...toolUse({ drafts: [] }), usage: USAGE }));
    const seen: AiUsage[] = [];
    expect(await callTool(CFG, CALL, (u) => seen.push(u))).toEqual({ drafts: [] });
    expect(seen).toEqual([{ inputTokens: 812, outputTokens: 96 }]);
  });

  it('counts a cut-off answer too, since the provider bills it', async () => {
    provider.on(() =>
      jsonResponse({ ...toolUse({ drafts: [] }), stop_reason: 'max_tokens', usage: USAGE }),
    );
    expect(await heard((on) => callTool(CFG, CALL, on))).toEqual([
      { inputTokens: 812, outputTokens: 96 },
    ]);
  });

  it('reports nothing when the provider omits or garbles the usage block', async () => {
    provider.on(() => jsonResponse(toolUse({ drafts: [] })));
    expect(await heard((on) => callTool(CFG, CALL, on))).toEqual([]);
    provider.on(() =>
      jsonResponse({
        ...toolUse({ drafts: [] }),
        usage: { input_tokens: '812', output_tokens: 96 },
      }),
    );
    expect(await heard((on) => callTool(CFG, CALL, on))).toEqual([]);
  });
});
