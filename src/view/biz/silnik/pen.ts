/** Drawing on a canvas for a picture that leaves the app: the letters, the photographs and the window of TAPI. */
import { data } from '../../api';
import type { MediaRef, Photo } from '../../api/contract';
import { cutSpot, outside, photoSpot, type Scene } from '../../kit/okno/place';
import { windowPath, type Box } from '../../kit/okno/shape';
import { sampleOf, sampleUrl } from '../../kit/samples';
import { fontReady } from '../../theme';
import { breakLines } from './lines';

export type Pen = CanvasRenderingContext2D;
export const HEAD = '"TAPI Head", "TAPI Sans", sans-serif';
export const BODY = '"TAPI Sans", sans-serif';

export async function sheet(width: number, height: number, ground: string): Promise<{ canvas: HTMLCanvasElement; pen: Pen }> {
  await fontReady;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no 2d canvas');
  pen.fillStyle = ground;
  pen.fillRect(0, 0, width, height);
  return { canvas, pen };
}
/** A JPEG: Instagram and a printer both take it, and it is a quarter of a PNG. */
export async function pictureOf(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.94));
  // Old phones have little memory for canvases and give it back late.
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('empty picture');
  return blob;
}

/* ─────────────────────────── letters ─── */

export interface Letters {
  width: number;
  /** The biggest letters allowed, px. They shrink until everything fits. */
  size: number;
  height?: number;
  lines?: number;
  weight?: number;
  font?: string;
  leading?: number;
}
export interface Laid {
  rows: string[];
  px: number;
  leading: number;
  height: number;
}
/** How a text is going to stand, before it is written. */
export function lay(pen: Pen, text: string, { width, size, height = Infinity, lines = 1, weight = 600, font = BODY, leading = font === HEAD ? 1 : 1.32 }: Letters): Laid {
  pen.font = `${weight} 100px ${font}`;
  const widthOf = (line: string) => pen.measureText(line).width;
  const sizeOf = (rows: string[]) => Math.min(size, (100 * width) / Math.max(1, ...rows.map(widthOf)), height / (rows.length * leading));
  const rows = breakLines(text, lines, widthOf, sizeOf);
  const px = Math.floor(sizeOf(rows));
  pen.font = `${weight} ${px}px ${font}`;
  return { rows, px, leading, height: rows.length * px * leading };
}
export interface Written extends Letters {
  x: number;
  /** Top of the first line. */
  y: number;
  color: string;
  align?: 'left' | 'center' | 'right';
}
/** Writes and returns where the next thing may begin. */
export function write(pen: Pen, text: string, { x, y, color, align = 'left', ...letters }: Written): number {
  if (!text.trim()) return y;
  const { rows, px, leading, height } = lay(pen, text, letters);
  Object.assign(pen, { fillStyle: color, textAlign: align, textBaseline: 'alphabetic' });
  const at = align === 'left' ? x : align === 'right' ? x + letters.width : x + letters.width / 2;
  rows.forEach((row, i) => pen.fillText(row, at, y + px * (0.36 + leading / 2) + i * px * leading));
  return y + height;
}

/* ─────────────────────────── photographs ─── */

const ADDRESS = /^(?:blob|data|https?):/;
/** The bytes, not an `<img>`: a picture from another address would lock the canvas. */
export async function bitmapOf(ref: MediaRef): Promise<ImageBitmap> {
  const sample = ADDRESS.test(ref) ? null : sampleOf(ref);
  const url = ADDRESS.test(ref) ? ref : sample ? await sampleUrl(sample) : await data.engine.media.url(ref);
  const answer = await fetch(url);
  if (!answer.ok) throw new Error('the picture is gone');
  return createImageBitmap(await answer.blob());
}

/** The photograph in the window of the logo, and the thing cut out of it stepping over the edge, as on the screens. */
export async function drawWindow(pen: Pen, box: Box, photo: Photo): Promise<void> {
  const sample = ADDRESS.test(photo.ref) ? null : sampleOf(photo.ref);
  const cut = photo.cut !== undefined ? photo.cut : (sample?.cut ?? null);
  const [picture, thing] = await Promise.all([bitmapOf(photo.ref), cut ? bitmapOf(cut.ref).catch(() => null) : null]);
  const ratio = picture.width / picture.height;
  const scene: Scene = {
    ratio, focal: photo.focal ?? { x: 0.5, y: 0.5 }, zoom: photo.zoom ?? 1,
    cut: cut && thing ? { ratio: cut.width / cut.height, at: 'at' in cut ? cut.at : undefined, pose: 'pose' in cut ? cut.pose : undefined, behind: 'behind' in cut ? cut.behind : undefined } : null,
  };
  const shape = windowPath(box, 0);
  const spot = photoSpot(box, scene, 0);
  pen.save();
  pen.clip(new Path2D(shape));
  pen.drawImage(picture, spot.x, spot.y, spot.w, spot.w / ratio);
  pen.restore();
  if (thing && scene.cut) {
    const at = cutSpot(box, scene, spot, 0);
    const edge = outside(box, scene);
    const top = box.y - box.h;
    const over = edge ? `M${edge.left} ${top}H${edge.right}V${Math.max(top, edge.low.right)}H${box.x + box.w / 2}V${Math.max(top, edge.low.left)}H${edge.left}Z` : '';
    pen.save();
    pen.clip(new Path2D(`${shape}${over}`));
    pen.drawImage(thing, at.x, at.y, at.w, at.w / scene.cut.ratio);
    pen.restore();
  }
  picture.close();
  thing?.close();
}
