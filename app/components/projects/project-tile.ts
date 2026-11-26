/** Pure helpers of the Teamify-style project card: the coloured initials mark, the bar colour, the counts. */
import type { ProjectListItem } from '@server/project/project.dto';

/** Tints for the initials mark; theme palette names (role aliases or Mantine defaults), never hex. */
export const MARK_COLORS = ['atlas', 'pink', 'cyan', 'grape', 'warn', 'ok'] as const;
export type MarkColor = (typeof MARK_COLORS)[number];

/** "Pixels Design" → "Pi": the first two letters, first one capitalised, like Teamify's tiles. */
export function projectInitials(name: string): string {
  const letters = name.replace(/[^\p{L}\p{N}]/gu, '');
  if (letters.length === 0) return '?';
  return letters.charAt(0).toUpperCase() + letters.slice(1, 2).toLowerCase();
}

/** Same project, same colour on every render and every device: a small hash of the id. */
export function markColor(id: string): MarkColor {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return MARK_COLORS[h % MARK_COLORS.length];
}

/** Bar colour says how the project is doing: late red, at risk amber, on track or done green. */
export function progressColor(p: Pick<ProjectListItem, 'status' | 'condition'>): string {
  if (p.status === 'completed') return 'ok';
  switch (p.condition?.level) {
    case 'off_track':
      return 'danger';
    case 'at_risk':
      return 'warn';
    case 'on_track':
      return 'ok';
    default:
      return 'atlas';
  }
}

/** Two digits at least, like Teamify's "02 / 56". */
export const padCount = (n: number) => String(Math.max(0, n)).padStart(2, '0');
