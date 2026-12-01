/**
 * AI model prices in USD per million tokens (super-admin only). Same guard pattern as `./ai-providers`: every handler starts with
 * `await requireRole(request, ROLES.SUPER_ADMIN)` from `../guard`.
 */
import { asc, eq } from 'drizzle-orm';
import { Elysia, status, t } from 'elysia';
import { invalidatePrices } from '../ai/ai.pricing';
import { AUDIT_ACTIONS, audit } from '../audit';
import { db } from '../db';
import { aiModelPrice } from '../db/schema.ai-usage';
import { requireRole } from '../guard';
import { ROLES } from '../permissions';

const MODEL_MAX_CHARS = 200;
const MAX_PRICE_USD = 1_000_000;
const NOT_FOUND = {
  error: 'Tarif tidak ditemukan. Muat ulang daftar lalu coba lagi.',
  code: 'PRICE_NOT_FOUND',
};

const body = t.Object({
  model: t.String(),
  inputUsdPerMtok: t.Number(),
  outputUsdPerMtok: t.Number(),
  /** Speech-to-text models: USD per audio minute; omit or null for token-priced models. */
  usdPerAudioMinute: t.Optional(t.Nullable(t.Number())),
});
type Body = typeof body.static;
type Row = typeof aiModelPrice.$inferSelect;

const dto = (r: Row) => ({
  id: r.id,
  model: r.model,
  inputUsdPerMtok: Number(r.inputUsdPerMtok),
  outputUsdPerMtok: Number(r.outputUsdPerMtok),
  usdPerAudioMinute: r.usdPerAudioMinute === null ? null : Number(r.usdPerAudioMinute),
  updatedAt: r.updatedAt.toISOString(),
});

function invalid(b: Body): string | null {
  const model = b.model.trim();
  if (!model || model.length > MODEL_MAX_CHARS)
    return `Nama model wajib diisi, maksimal ${MODEL_MAX_CHARS} karakter.`;
  for (const v of [b.inputUsdPerMtok, b.outputUsdPerMtok]) {
    if (!Number.isFinite(v) || v < 0 || v > MAX_PRICE_USD)
      return 'Tarif harus angka 0 atau lebih (USD per juta token).';
  }
  const audio = b.usdPerAudioMinute;
  if (audio != null && (!Number.isFinite(audio) || audio < 0 || audio > MAX_PRICE_USD))
    return 'Tarif suara harus angka 0 atau lebih (USD per menit audio).';
  return null;
}

const audioOf = (b: Body): string | null =>
  b.usdPerAudioMinute == null ? null : String(b.usdPerAudioMinute);

const bad = (error: string) => status(400, { error, code: 'INVALID_PRICE' });

/** Routes under `/api/ai-providers/prices`; mounted by `./ai-ops` before `aiProvidersApi`. */
export const aiPricesApi = new Elysia({ prefix: '/ai-providers/prices' })
  .get('/', async ({ request }) => {
    await requireRole(request, ROLES.SUPER_ADMIN);
    const rows = await db.select().from(aiModelPrice).orderBy(asc(aiModelPrice.model)).limit(500);
    return { items: rows.map(dto) };
  })
  .put(
    '/',
    async ({ request, body: b }) => {
      const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
      const problem = invalid(b);
      if (problem) return bad(problem);
      const values = {
        model: b.model.trim(),
        inputUsdPerMtok: String(b.inputUsdPerMtok),
        outputUsdPerMtok: String(b.outputUsdPerMtok),
        usdPerAudioMinute: audioOf(b),
        updatedBy: user.id,
      };
      const [row] = await db
        .insert(aiModelPrice)
        .values(values)
        .onConflictDoUpdate({
          target: aiModelPrice.model,
          set: { ...values, updatedAt: new Date() },
        })
        .returning();
      invalidatePrices();
      void audit({
        actor: user,
        headers: request.headers,
        action: AUDIT_ACTIONS.AI_PRICE_UPDATE,
        targetType: 'ai_provider',
        targetId: `price:${values.model}`,
        summary: `Tarif model "${values.model}" disimpan`,
        meta: { model: values.model, input: b.inputUsdPerMtok, output: b.outputUsdPerMtok },
      });
      return { item: dto(row) };
    },
    { body },
  )
  .put(
    '/:id',
    async ({ request, params, body: b }) => {
      const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
      const problem = invalid(b);
      if (problem) return bad(problem);
      const model = b.model.trim();
      const [exists] = await db
        .select({ id: aiModelPrice.id })
        .from(aiModelPrice)
        .where(eq(aiModelPrice.id, params.id));
      if (!exists) return status(404, NOT_FOUND);
      const [clash] = await db
        .select({ id: aiModelPrice.id })
        .from(aiModelPrice)
        .where(eq(aiModelPrice.model, model));
      if (clash && clash.id !== params.id) return bad(`Model "${model}" sudah punya tarif lain.`);
      const [row] = await db
        .update(aiModelPrice)
        .set({
          model,
          inputUsdPerMtok: String(b.inputUsdPerMtok),
          outputUsdPerMtok: String(b.outputUsdPerMtok),
          usdPerAudioMinute: audioOf(b),
          updatedBy: user.id,
          updatedAt: new Date(),
        })
        .where(eq(aiModelPrice.id, params.id))
        .returning();
      if (!row) return status(404, NOT_FOUND);
      invalidatePrices();
      void audit({
        actor: user,
        headers: request.headers,
        action: AUDIT_ACTIONS.AI_PRICE_UPDATE,
        targetType: 'ai_provider',
        targetId: `price:${model}`,
        summary: `Tarif model "${model}" diubah`,
        meta: { model, input: b.inputUsdPerMtok, output: b.outputUsdPerMtok },
      });
      return { item: dto(row) };
    },
    { body },
  )
  .delete('/:id', async ({ request, params }) => {
    const { user } = await requireRole(request, ROLES.SUPER_ADMIN);
    const [row] = await db.delete(aiModelPrice).where(eq(aiModelPrice.id, params.id)).returning();
    if (!row) return status(404, NOT_FOUND);
    invalidatePrices();
    void audit({
      actor: user,
      headers: request.headers,
      action: AUDIT_ACTIONS.AI_PRICE_UPDATE,
      targetType: 'ai_provider',
      targetId: `price:${row.model}`,
      summary: `Tarif model "${row.model}" dihapus`,
      meta: { model: row.model, deleted: true },
    });
    return { ok: true };
  });
