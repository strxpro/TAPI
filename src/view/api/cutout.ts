/**
 * A thing lifted out of a photograph (on an iPhone: hold the dish, then copy or save it). Pure numbers again:
 * is there really no background, where does the thing begin, and where did it lie in its own photograph.
 */
import type { PhotoCut } from './contract';
import type { Pixels } from './tint';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SEEN = 24;

/** The box around everything that can be seen. `null`: nothing was cut out, or nothing is left. */
export function thingIn({ data, width, height }: Pixels): Box | null {
  let [left, top, right, bottom, seen] = [width, height, -1, -1, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 255) <= SEEN) continue;
      seen++;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  const share = seen / (width * height);
  // Round corners of a screenshot are not a thing without its background.
  if (share < 0.004 || share > 0.97) return null;
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** The longer side of the copies to compare. */
export const FIT_EDGE = 96;
/** The mean difference of a channel, 0–255, below which it is the same thing. */
const SAME = 21;

interface Dots {
  x: Float32Array;
  y: Float32Array;
  /** Three for each dot. */
  rgb: Float32Array;
}
/** Some points of the thing, spread evenly, away from its soft edge. */
function dotsOf({ data, width, height }: Pixels, most: number): Dots {
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3]! > 230;
  const found: number[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (solid(x, y) && solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1)) found.push(y * width + x);
  const step = Math.max(1, found.length / most);
  const picked: number[] = [];
  for (let i = 0; i < found.length; i += step) picked.push(found[Math.floor(i)]!);
  const dots: Dots = { x: new Float32Array(picked.length), y: new Float32Array(picked.length), rgb: new Float32Array(picked.length * 3) };
  picked.forEach((at, i) => {
    dots.x[i] = (at % width) / width;
    dots.y[i] = Math.floor(at / width) / width;
    for (let c = 0; c < 3; c++) dots.rgb[i * 3 + c] = data[at * 4 + c]!;
  });
  return dots;
}

/** How different the photograph is from the thing laid at x, y with the width w (px of the photograph). Gives up above `limit`. */
function differs({ data, width, height }: Pixels, dots: Dots, x: number, y: number, w: number, limit: number): number {
  const count = dots.x.length;
  const enough = limit * count * 3;
  let sum = 0;
  let out = 0;
  for (let i = 0; i < count; i++) {
    const px = Math.round(x + dots.x[i]! * w);
    const py = Math.round(y + dots.y[i]! * w);
    if (px < 0 || py < 0 || px >= width || py >= height) {
      // A little may stand out: the copies are small and rounded.
      if (++out > count * 0.06) return Infinity;
      continue;
    }
    const at = (py * width + px) * 4;
    for (let c = 0; c < 3; c++) sum += Math.abs(data[at + c]! - dots.rgb[i * 3 + c]!);
    if (sum > enough) return Infinity;
  }
  return sum / ((count - out) * 3);
}

/**
 * Where the thing lies in the photograph it came from, in parts of the photograph: ready for `cut.at`. `null`: it is a
 * thing from another picture, and stands in the window in its own `pose`. Both as copies of `FIT_EDGE` px.
 */
export function placeOf(photo: Pixels, thing: Pixels): NonNullable<PhotoCut['at']> | null {
  const few = dotsOf(thing, 90);
  const many = dotsOf(thing, 700);
  if (few.x.length < 24) return null;
  const tall = thing.height / thing.width;
  let best = { x: 0, y: 0, w: 0, off: Infinity };
  for (let w = photo.width; w >= photo.width * 0.12; w /= 1.05) {
    if (w * tall > photo.height * 1.03) continue;
    for (let y = -1; y <= photo.height - w * tall + 1; y += 1.5) {
      for (let x = -1; x <= photo.width - w + 1; x += 1.5) {
        const off = differs(photo, few, x, y, w, best.off);
        if (off < best.off) best = { x, y, w, off };
      }
    }
  }
  if (best.off > SAME * 1.7) return null;
  // Closer and closer around the best one, with many more points.
  best.off = differs(photo, many, best.x, best.y, best.w, Infinity);
  for (let step = 1.6; step > 0.12; step /= 1.6) {
    for (let moved = true; moved; ) {
      moved = false;
      for (const [dx, dy, dw] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [-0.5, -0.5 * tall, 1], [0.5, 0.5 * tall, -1]] as const) {
        const next = { x: best.x + dx * step, y: best.y + dy * step, w: best.w + dw * step };
        const off = differs(photo, many, next.x, next.y, next.w, best.off);
        if (off < best.off - 1e-6) {
          best = { ...next, off };
          moved = true;
        }
      }
    }
  }
  if (best.off > SAME) return null;
  const part = (value: number, of: number) => Math.round(Math.min(1, Math.max(0, value / of)) * 10_000) / 10_000;
  return { x: part(best.x, photo.width), y: part(best.y, photo.height), w: part(best.w, photo.width) };
}
