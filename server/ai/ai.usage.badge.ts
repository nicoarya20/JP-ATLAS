/** Sidebar badge of /dev/ai-usage. */
import { sql } from 'drizzle-orm';
import { db } from '../db';
import { aiUsageEvent } from '../db/schema.ai-usage';
import { logger } from '../logger';
import type { SidebarBadge } from '../sidebar-badges';
import { quotaDayWindow } from './ai.quota';

/** Red count of failed AI attempts today, else the calls of today in gray, else nothing; null on failure. */
export async function aiUsageBadge(): Promise<SidebarBadge | null> {
  try {
    const { start } = await quotaDayWindow();
    const [r] = await db
      .select({
        errors: sql<number>`count(*) filter (where ${aiUsageEvent.status} = 'error')::int`,
        calls: sql<number>`count(*) filter (where ${aiUsageEvent.attempt} = 1)::int`,
      })
      .from(aiUsageEvent)
      .where(sql`${aiUsageEvent.createdAt} >= ${start.toISOString()}::timestamptz`);
    if (r && r.errors > 0) {
      return {
        value: r.errors,
        color: 'red',
        tone: 'alert',
        tooltip: `${r.errors} panggilan AI gagal hari ini`,
      };
    }
    if (r && r.calls > 0) {
      return {
        value: r.calls,
        color: 'gray',
        tone: 'info',
        tooltip: `${r.calls} panggilan AI hari ini`,
      };
    }
    return null;
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, 'ai usage badge failed');
    return null;
  }
}
