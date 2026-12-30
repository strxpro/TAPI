import black from './media/still-black.webp';
import white from './media/still-white.webp';
import pose from './media/still.json';
import { drawLabel, PRINT_HEIGHT, PRINT_WIDTH } from './label';
import type { StandPrint } from './types';

/**
 * A photograph of the stand without WebGL. The two bodies were rendered beforehand from the same scene
 * (`dev/render.mjs`), with an empty label; here only the print is laid onto it in perspective.
 * One picture takes a few dozen milliseconds, once: it is kept for the next time.
 */

const BODY = { black, white } as const;
const KEEP = 8;
const pictures = new Map<string, Promise<string>>();

/** Address of a transparent square picture, the stand in its starting pose. */
export function standStill(print: StandPrint): Promise<string> {
  const key = JSON.stringify(print);
  const known = pictures.get(key);
  if (known) {
    pictures.delete(key);
    pictures.set(key, known);
    return known;
  }
  const picture = compose(print);
  pictures.set(key, picture);
  picture.catch(() => pictures.delete(key));
  const oldest = pictures.keys().next().value;
  if (pictures.size > KEEP && oldest !== undefined) {
    const old = pictures.get(oldest);
    pictures.delete(oldest);
    // Pictures already on the screen stay there; only the address stops working.
    void old?.then((url) => URL.revokeObjectURL(url), () => undefined);
  }
  return picture;
}

async function compose(print: StandPrint): Promise<string> {
  const [body, label] = await Promise.all([load(BODY[print.color]), drawLabel(print)]);
  const size = pose.size;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('2D canvas is not available');
  pen.drawImage(body, 0, 0, size, size);
  // The body carries the gloss of an empty black label; the print adds its own colours to it.
  pen.globalCompositeOperation = 'lighter';
  pen.drawImage(lay(label, size, pose.corners, pose.gain[print.color]), 0, 0);
  label.width = label.height = 0;
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.92));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('The picture could not be saved');
  return URL.createObjectURL(blob);
}

async function load(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

type Corner = readonly number[];

/** The print seen in perspective: for every pixel of the picture the place on the print is looked up. */
function lay(label: HTMLCanvasElement, size: number, corners: readonly Corner[], gain: number): HTMLCanvasElement {
  // Half size first: the picture shows the label at about that scale, so nothing has to be skipped over.
  const w = PRINT_WIDTH / 2;
  const h = Math.round(PRINT_HEIGHT / 2);
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const from = small.getContext('2d', { willReadFrequently: true });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const to = canvas.getContext('2d');
  if (!from || !to) throw new Error('2D canvas is not available');
  // The sheet has round corners at the top.
  from.beginPath();
  from.roundRect(0, 0, w, h, [w * 0.036, w * 0.036, 0, 0]);
  from.clip();
  from.drawImage(label, 0, 0, w, h);
  const source = from.getImageData(0, 0, w, h).data;
  const picture = to.createImageData(size, size);
  const target = picture.data;

  const m = inverse(squareToQuad(corners.map(([x = 0, y = 0]) => [x * size, y * size])));
  const xs = corners.map(([x = 0]) => x * size);
  const ys = corners.map(([, y = 0]) => y * size);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const depth = m[6]! * px + m[7]! * py + m[8]!;
      const u = ((m[0]! * px + m[1]! * py + m[2]!) / depth) * w - 0.5;
      const v = ((m[3]! * px + m[4]! * py + m[5]!) / depth) * h - 0.5;
      if (u < -1 || v < -1 || u > w || v > h) continue;
      const u0 = Math.floor(u);
      const v0 = Math.floor(v);
      const fu = u - u0;
      const fv = v - v0;
      const at = (y * size + x) * 4;
      // Colours are weighted by coverage, so the edge of the print fades instead of going dark.
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < 4; k++) {
        const su = u0 + (k & 1);
        const sv = v0 + (k >> 1);
        if (su < 0 || sv < 0 || su >= w || sv >= h) continue;
        const s = (sv * w + su) * 4;
        const weight = (k & 1 ? fu : 1 - fu) * (k >> 1 ? fv : 1 - fv) * (source[s + 3] ?? 0);
        r += weight * (source[s] ?? 0);
        g += weight * (source[s + 1] ?? 0);
        b += weight * (source[s + 2] ?? 0);
        a += weight;
      }
      if (!a) continue;
      target[at] = (r / a) * gain;
      target[at + 1] = (g / a) * gain;
      target[at + 2] = (b / a) * gain;
      target[at + 3] = a;
    }
  }
  to.putImageData(picture, 0, 0);
  return canvas;
}

/** Projective map from the unit square to four corners (top left, top right, bottom right, bottom left). */
function squareToQuad(q: number[][]): number[] {
  const [[x0 = 0, y0 = 0] = [], [x1 = 0, y1 = 0] = [], [x2 = 0, y2 = 0] = [], [x3 = 0, y3 = 0] = []] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

function inverse(m: number[]): number[] {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0] = m;
  return [
    e * i - f * h, c * h - b * i, b * f - c * e,
    f * g - d * i, a * i - c * g, c * d - a * f,
    d * h - e * g, b * g - a * h, a * e - b * d,
  ];
}
