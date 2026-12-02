/** Pure HTTP `Range` parsing for a single resource of known size (RFC 9110 §14), bytes unit only. */

export type RangeResult =
  /** No usable `Range`: answer 200 with the whole body. */
  | { kind: 'full' }
  /** One satisfiable range, both ends inclusive and clamped to the resource. */
  | { kind: 'partial'; start: number; end: number }
  /** Multiple ranges or none inside the resource: answer 416. */
  | { kind: 'unsatisfiable' };

const SINGLE = /^(\d*)-(\d*)$/;

/**
 * Parses a `Range` header against a resource of `size` bytes. A missing header, another unit or a
 * malformed spec is ignored (`full`, as the RFC says); several ranges are refused (`unsatisfiable`).
 */
export function parseRange(header: string | null | undefined, size: number): RangeResult {
  if (!header) return { kind: 'full' };
  const m = /^\s*bytes\s*=\s*(.+)$/i.exec(header);
  if (!m?.[1]) return { kind: 'full' };
  const spec = m[1].trim();
  if (spec.includes(',')) return { kind: 'unsatisfiable' };
  const parts = SINGLE.exec(spec);
  if (!parts) return { kind: 'full' };
  const [, from = '', to = ''] = parts;
  if (from === '' && to === '') return { kind: 'full' };

  if (from === '') {
    // Suffix: the last n bytes.
    const n = Number(to);
    if (n === 0 || size === 0) return { kind: 'unsatisfiable' };
    return { kind: 'partial', start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(from);
  const end = to === '' ? size - 1 : Number(to);
  if (to !== '' && end < start) return { kind: 'full' };
  if (start >= size) return { kind: 'unsatisfiable' };
  return { kind: 'partial', start, end: Math.min(end, size - 1) };
}
