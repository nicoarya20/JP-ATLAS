/** Sidebar badge of /dev/ai: counts the problems (slots that cannot be decrypted, failed tests); one cheap aggregate. */
import { sql } from 'drizzle-orm';
import { db } from '../db';
import { aiProviderSlot } from '../db/schema';
import { breakerView } from './ai.breaker';
import { masterKeyReady } from './ai.crypto';

export type AiBadgeState = {
  slots: number;
  failedTests: number;
  masterKeyMissing: boolean;
  /** Slots whose breaker is open or red right now (in-memory state). */
  brokenSlots?: number;
};

/** Slot counts and whether the master key is missing while slots exist. */
export async function aiBadgeState(): Promise<AiBadgeState> {
  const [row] = await db
    .select({
      slots: sql<number>`count(*)::int`,
      failed: sql<number>`count(*) filter (where ${aiProviderSlot.lastTestOk} = false)::int`,
    })
    .from(aiProviderSlot);
  const ids = await db.select({ id: aiProviderSlot.id }).from(aiProviderSlot);
  const brokenSlots = ids.filter(({ id }) => {
    const v = breakerView(id);
    return v.state !== 'closed' || v.hard !== null;
  }).length;
  const slots = row?.slots ?? 0;
  return {
    slots,
    failedTests: row?.failed ?? 0,
    masterKeyMissing: slots > 0 && !masterKeyReady(),
    brokenSlots,
  };
}

/** The problem count and a tooltip, or null when nothing needs attention. */
export function aiBadgeAlert(s: AiBadgeState): { value: number; tooltip: string } | null {
  const parts: string[] = [];
  if (s.masterKeyMissing) parts.push('kunci utama enkripsi (SIMPLE_PM_AI_MASTER_KEY) belum diatur');
  if (s.failedTests > 0) parts.push(`${s.failedTests} slot gagal uji koneksi`);
  const broken = s.brokenSlots ?? 0;
  if (broken > 0) parts.push(`${broken} slot sedang dibuka pemutus sirkuit atau ditandai merah`);
  if (parts.length === 0) return null;
  return {
    value: s.failedTests + broken + (s.masterKeyMissing ? 1 : 0),
    tooltip: `Perlu perhatian: ${parts.join(', ')}`,
  };
}
