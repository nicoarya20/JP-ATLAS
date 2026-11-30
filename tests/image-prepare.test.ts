/** Size math of the photo prepared before upload (05-events #7): longest side at most 1568 px. */
import { describe, expect, it } from 'bun:test';
import {
  fitWithin,
  IMAGE_PREPARE_MESSAGE,
  ImagePrepareError,
  PHOTO_MAX_SIDE,
} from '../app/lib/image-prepare';

describe('fitWithin', () => {
  it('keeps a photo that already fits, never enlarging it', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(PHOTO_MAX_SIDE, 10)).toEqual({ width: PHOTO_MAX_SIDE, height: 10 });
  });

  it('scales a landscape photo by its width and a portrait one by its height', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1568, height: 1176 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1176, height: 1568 });
  });

  it('keeps the aspect ratio within a pixel and never collapses a side to zero', () => {
    const { width, height } = fitWithin(4000, 3);
    expect(width).toBe(PHOTO_MAX_SIDE);
    expect(height).toBe(1);
    const odd = fitWithin(3001, 2001, 1000);
    expect(Math.abs(odd.width / odd.height - 3001 / 2001)).toBeLessThan(0.01);
  });

  it('refuses sizes that are not a real image', () => {
    expect(() => fitWithin(0, 100)).toThrow(RangeError);
    expect(() => fitWithin(100, Number.NaN)).toThrow(RangeError);
    expect(() => fitWithin(100, 100, 0)).toThrow(RangeError);
  });
});

describe('ImagePrepareError', () => {
  it('carries the message the user reads', () => {
    const err = new ImagePrepareError(new Error('decode failed'));
    expect(err.message).toBe(IMAGE_PREPARE_MESSAGE);
    expect(err.message).toBe('Format foto belum didukung. Simpan sebagai JPG lalu coba lagi.');
  });
});
