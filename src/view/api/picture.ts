/** A clean picture for both engines. Apart from the live one, so the demo does not bring the database client along. */
import { LIMITS } from '../config/business';
import { ApiError } from './contract';

const broken = (): ApiError<'server'> => new ApiError('server', { ref: null });

const MAX_EDGE = 2_000;

/**
 * Draws the picture again as a JPEG of at most 2000 px. What the camera hid in the file (place, date, phone)
 * is not drawn, so it never leaves the phone.
 */
export async function redraw(file: Blob): Promise<{ blob: Blob; width: number; height: number; color: string }> {
  const image = await createImageBitmap(file).catch(() => {
    throw new ApiError('invalid', { fields: { photo: 'format' } });
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const paint = canvas.getContext('2d');
  if (!paint) throw broken();
  paint.imageSmoothingQuality = 'high';
  // A transparent PNG would turn black.
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  let blob: Blob | null = null;
  for (const quality of [0.82, 0.68, 0.5]) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= LIMITS.photoBytes) break;
  }
  if (!blob) throw broken();
  if (blob.size > LIMITS.photoBytes) throw new ApiError('invalid', { fields: { photo: 'too_big' } });
  return { blob, width: canvas.width, height: canvas.height, color: averageColor(canvas) };
}

/** Shown in the frame until the file arrives. */
function averageColor(source: HTMLCanvasElement): string {
  const small = document.createElement('canvas');
  small.width = small.height = 8;
  const paint = small.getContext('2d', { willReadFrequently: true });
  if (!paint) return '#808080';
  paint.drawImage(source, 0, 0, 8, 8);
  const { data } = paint.getImageData(0, 0, 8, 8);
  const channel = (offset: number) => {
    let sum = 0;
    for (let i = offset; i < data.length; i += 4) sum += data[i] ?? 0;
    return Math.round(sum / (data.length / 4)).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}
