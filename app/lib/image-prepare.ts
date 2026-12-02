/**
 * Prepares a photo of the minutes before upload (05-events #7): turned upright from its EXIF
 * orientation, scaled so its longest side is at most `PHOTO_MAX_SIDE`, and re-encoded as JPEG.
 * Re-encoding through a canvas drops every EXIF field, GPS position included, so the photo that
 * leaves the device carries pixels only. Browser-only; the size math is pure and tested alone.
 */
import { getActiveLocale, NAMESPACES } from '~/i18n';

/** Longest side sent to the reader: larger photos cost more and read no better. */
export const PHOTO_MAX_SIDE = 1568;
export const PHOTO_JPEG_QUALITY = 0.85;
export const PREPARED_PHOTO_TYPE = 'image/jpeg';
export const PREPARED_PHOTO_NAME = 'catatan-rapat.jpg';
export const IMAGE_PREPARE_MESSAGE = NAMESPACES.eventOutcomes.id.transport.imageUnsupported;

/** A photo the browser could not decode or encode; its message is meant for the user. */
export class ImagePrepareError extends Error {
  constructor(cause?: unknown) {
    super(
      NAMESPACES.eventOutcomes[getActiveLocale()].transport.imageUnsupported,
      cause === undefined ? undefined : { cause },
    );
    this.name = 'ImagePrepareError';
  }
}

export type Size = { width: number; height: number };

/** The size that keeps the aspect ratio and fits `max` on the longest side; never enlarges. */
export function fitWithin(width: number, height: number, max: number = PHOTO_MAX_SIDE): Size {
  if (!(width > 0) || !(height > 0) || !(max > 0)) {
    throw new RangeError(`Cannot fit a ${width}x${height} image within ${max} px`);
  }
  const longest = Math.max(width, height);
  if (longest <= max) return { width: Math.round(width), height: Math.round(height) };
  const scale = max / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function encode(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, PREPARED_PHOTO_TYPE, PHOTO_JPEG_QUALITY));
}

/** Upright, scaled, EXIF-free JPEG of `file`; throws `ImagePrepareError` when it cannot be read. */
export async function prepareImage(file: Blob): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (err) {
    throw new ImagePrepareError(err);
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImagePrepareError();
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await encode(canvas);
    if (!blob) throw new ImagePrepareError();
    return new File([blob], PREPARED_PHOTO_NAME, { type: PREPARED_PHOTO_TYPE });
  } catch (err) {
    throw err instanceof ImagePrepareError ? err : new ImagePrepareError(err);
  } finally {
    bitmap.close();
  }
}
