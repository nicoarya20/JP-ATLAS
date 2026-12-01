/** extractOutcomes: request limits, validation wiring, failure mapping, and no minutes in any log. */
import { afterAll, afterEach, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { MEETING_NOTE_TEXT_MAX, MEETING_OUTCOMES_MAX_TOKENS } from '../../server/ai/meeting.limits';
import { OUTCOMES_TOOL_NAME } from '../../server/ai/meeting-outcomes.prompt';
import { extractOutcomes } from '../../server/ai/meeting-outcomes.service';
import { logger } from '../../server/logger';
import { installProviderStub, jsonResponse } from '../support/ai';
import { purgeEnvLedgerSince } from '../support/ai.ledger-cleanup';

const NOTE = 'Rina menyiapkan anggaran rahasia besok.'; // test-only: must never reach a log
const INPUT = {
  noteText: NOTE,
  eventTitle: 'Rapat anggaran',
  meetingDate: '2026-11-26',
  today: '2026-11-26',
  people: [
    { id: 'user-rina', name: 'Rina', present: true },
    { id: 'user-dodi', name: 'Dodi', present: false },
  ],
};

const provider = installProviderStub();
const answer = (input: unknown, extra: Record<string, unknown> = {}) =>
  provider.on(() =>
    jsonResponse({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', name: OUTCOMES_TOOL_NAME, input }],
      usage: { input_tokens: 900, output_tokens: 120 },
      ...extra,
    }),
  );

const saved = process.env.SIMPLE_PM_AI;
const spies = (['info', 'warn', 'error'] as const).map((level) =>
  spyOn(logger, level).mockImplementation(() => undefined),
);
const fileStart = new Date();
beforeAll(() => {
  process.env.SIMPLE_PM_AI = 'test-key-not-real'; // test-only
});
afterAll(async () => {
  await purgeEnvLedgerSince(fileStart, ['meeting_outcomes']);
  if (saved === undefined) delete process.env.SIMPLE_PM_AI;
  else process.env.SIMPLE_PM_AI = saved;
  for (const s of spies) s.mockRestore();
});
afterEach(() => {
  for (const s of spies) s.mockClear();
});
const logged = () => JSON.stringify(spies.flatMap((s) => s.mock.calls));

describe('extractOutcomes', () => {
  it('sends the minutes with refs and the meeting limits, and returns validated items', async () => {
    answer({
      items: [
        {
          kind: 'task',
          text: 'Siapkan anggaran',
          evidence_quote: 'Rina menyiapkan anggaran rahasia besok',
          assignee_ref: 'p1',
          assignee_heard: 'Rina',
          due: { kind: 'offset', days: 1 },
        },
      ],
    });
    const r = await extractOutcomes(INPUT, { eventId: 'e1', userId: 'u1' });
    expect(r).toEqual({
      ok: true,
      items: [
        {
          kind: 'task',
          text: 'Siapkan anggaran',
          evidenceQuote: 'Rina menyiapkan anggaran rahasia besok',
          assigneeId: 'user-rina',
          assigneeHeard: 'Rina',
          dueDate: '2026-11-27',
        },
      ],
    });
    const body = provider.calls[0]?.body;
    expect(body.max_tokens).toBe(MEETING_OUTCOMES_MAX_TOKENS);
    expect(body.messages[0].content).toContain('<notulensi>');
    expect(body.messages[0].content).not.toContain('user-rina');
    const info = JSON.stringify(spies[0]?.mock.calls);
    expect(info).toContain('"items":1');
    expect(info).toContain('"inputTokens":900');
    expect(logged()).not.toContain('anggaran');
  });

  it('maps a provider failure to unavailable and logs no minutes', async () => {
    provider.http(503, { error: NOTE });
    expect(await extractOutcomes(INPUT, { eventId: 'e1' })).toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(logged()).toContain('e1');
    expect(logged()).not.toContain('anggaran');
    expect(logged()).not.toContain('Rina');
  });

  it('maps a cut-off or broken answer to unavailable', async () => {
    answer({ items: [] }, { stop_reason: 'max_tokens' });
    expect(await extractOutcomes(INPUT)).toEqual({ ok: false, reason: 'unavailable' });
    answer({ items: Array.from({ length: 31 }, () => ({ kind: 'info', text: NOTE })) });
    expect(await extractOutcomes(INPUT)).toEqual({ ok: false, reason: 'unavailable' });
    expect(logged()).not.toContain('anggaran');
  });

  it('refuses empty or too long minutes before calling the provider', async () => {
    expect(await extractOutcomes({ ...INPUT, noteText: '  \n ' })).toEqual({
      ok: false,
      reason: 'empty',
    });
    const long = 'a'.repeat(MEETING_NOTE_TEXT_MAX + 1);
    expect(await extractOutcomes({ ...INPUT, noteText: long })).toEqual({
      ok: false,
      reason: 'too_long',
    });
    expect(provider.calls).toHaveLength(0);
  });

  it('answers disabled without a key', async () => {
    delete process.env.SIMPLE_PM_AI;
    try {
      expect(await extractOutcomes(INPUT)).toEqual({ ok: false, reason: 'disabled' });
      expect(provider.calls).toHaveLength(0);
    } finally {
      process.env.SIMPLE_PM_AI = 'test-key-not-real'; // test-only
    }
  });
});
