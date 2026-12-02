/** Pure `Range` parsing for recording playback. */
import { describe, expect, it } from 'bun:test';
import { parseRange } from '../../server/event/note-recordings.range';

const SIZE = 1000;

describe('parseRange', () => {
  it('answers the whole file without a header', () => {
    expect(parseRange(null, SIZE)).toEqual({ kind: 'full' });
    expect(parseRange('', SIZE)).toEqual({ kind: 'full' });
  });

  it('parses a-b, a- and -n', () => {
    expect(parseRange('bytes=0-99', SIZE)).toEqual({ kind: 'partial', start: 0, end: 99 });
    expect(parseRange('bytes=900-', SIZE)).toEqual({ kind: 'partial', start: 900, end: 999 });
    expect(parseRange('bytes=-100', SIZE)).toEqual({ kind: 'partial', start: 900, end: 999 });
  });

  it('clamps the end and an oversized suffix to the file', () => {
    expect(parseRange('bytes=990-5000', SIZE)).toEqual({ kind: 'partial', start: 990, end: 999 });
    expect(parseRange('bytes=-5000', SIZE)).toEqual({ kind: 'partial', start: 0, end: 999 });
  });

  it('refuses a start beyond the file, a zero suffix and any range on an empty file', () => {
    expect(parseRange('bytes=1000-', SIZE)).toEqual({ kind: 'unsatisfiable' });
    expect(parseRange('bytes=5000-6000', SIZE)).toEqual({ kind: 'unsatisfiable' });
    expect(parseRange('bytes=-0', SIZE)).toEqual({ kind: 'unsatisfiable' });
    expect(parseRange('bytes=0-', 0)).toEqual({ kind: 'unsatisfiable' });
  });

  it('refuses multiple ranges', () => {
    expect(parseRange('bytes=0-10,20-30', SIZE)).toEqual({ kind: 'unsatisfiable' });
  });

  it('ignores another unit and malformed or inverted specs', () => {
    for (const h of ['items=0-5', 'bytes=abc', 'bytes=-', 'bytes=50-10', 'bytes=1-2-3']) {
      expect(parseRange(h, SIZE)).toEqual({ kind: 'full' });
    }
  });
});
