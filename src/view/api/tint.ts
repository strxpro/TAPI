/**
 * What a picture says about itself: the hue its place can be painted in, and where a small window should look.
 * Pure numbers from a small copy of the picture (48 px on the longer side is enough), so the phone counts it
 * while sending, before anybody is asked anything. The owner can always choose otherwise.
 */
export interface Pixels {
  /** RGBA, row by row, as `getImageData` gives it. */
  data: ArrayLike<number>;
  width: number;
  height: number;
}
export interface Tint {
  /** 0–359 in OKLCH. `null`: the picture has no colour of its own, only greys, skin and wood. */
  hue: number | null;
  /** The middle of what is worth seeing, 0–1. */
  focal: { x: number; y: number };
  /** How much closer to look, 1–1.8. More than 1 only when something small lies on something plain. */
  zoom: number;
}

/** The longer side of the copy to count from. */
export const TINT_EDGE = 48;
const BIN = 10;
const BINS = 360 / BIN;

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const hundredth = (v: number) => Math.round(v * 100) / 100;
const linear = (byte: number) => {
  const v = byte / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** sRGB bytes → OKLab. */
function lab(r: number, g: number, b: number): [L: number, a: number, b: number] {
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** Human skin of every shade lies in this corner, and so do bare wood, cardboard and tan leather. */
const skinLike = (L: number, C: number, h: number) => h > 22 && h < 86 && C < 0.128 && L > 0.24 && L < 0.94;

/** A hand that holds the dish is less worth seeing than the dish. */
const isHand = ({ L, C, h }: { L: number; C: number; h: number }) => skinLike(L, C, h) && C < 0.1 && L > 0.55;

/** How strongly one point speaks for its hue: nothing for grey, black and blown-out white. */
function voice(L: number, C: number, h: number): number {
  if (C < 0.045 || L < 0.16 || L > 0.97 || skinLike(L, C, h)) return 0;
  return (C - 0.03) * (L < 0.3 ? 0.5 : 1);
}

function hueOf(points: readonly { L: number; C: number; h: number; near: number }[], seen: number): number | null {
  const bins = new Float64Array(BINS);
  let loud = 0;
  for (const { L, C, h, near } of points) {
    const v = voice(L, C, h) * near;
    if (!v) continue;
    bins[Math.floor(h / BIN) % BINS]! += v;
    loud++;
  }
  // A red dot on a grey wall is not the colour of the place.
  if (loud < seen * 0.03) return null;
  let best = 0;
  let most = -1;
  for (let i = 0; i < BINS; i++) {
    const sum = bins[i]! + 0.7 * (bins[(i + 1) % BINS]! + bins[(i + BINS - 1) % BINS]!) + 0.25 * (bins[(i + 2) % BINS]! + bins[(i + BINS - 2) % BINS]!);
    if (sum > most) [best, most] = [i, sum];
  }
  const middle = (best + 0.5) * BIN;
  let x = 0;
  let y = 0;
  for (const { L, C, h, near } of points) {
    const away = Math.abs(((h - middle + 540) % 360) - 180);
    if (away > 28) continue;
    const v = voice(L, C, h) * near;
    x += v * Math.cos((h * Math.PI) / 180);
    y += v * Math.sin((h * Math.PI) / 180);
  }
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360) % 360;
}

/** Where a share of the whole lies: the ends of the middle `part`. */
function spanOf(sums: Float64Array, part: number): [from: number, to: number] {
  const all = sums.reduce((a, b) => a + b, 0);
  const cut = ((1 - part) / 2) * all;
  let at = 0;
  let sum = 0;
  while (at < sums.length - 1 && sum + sums[at]! < cut) sum += sums[at++]!;
  let end = sums.length - 1;
  sum = 0;
  while (end > at && sum + sums[end]! < cut) sum += sums[end--]!;
  return [at / sums.length, (end + 1) / sums.length];
}

/** The middle value. */
const middle = (values: number[]): number => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

export function tintOf({ data, width, height }: Pixels): Tint {
  const points: { L: number; C: number; h: number; near: number; a: number; b: number; x: number; y: number }[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if ((data[at + 3] ?? 255) < 128) continue;
      const [L, a, b] = lab(data[at]!, data[at + 1]!, data[at + 2]!);
      const u = (x + 0.5) / width - 0.5;
      const v = (y + 0.5) / height - 0.5;
      points.push({ L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, near: 1 - 0.8 * (u * u + v * v), a, b, x, y });
    }
  }
  const calm: Tint = { hue: null, focal: { x: 0.5, y: 0.5 }, zoom: 1 };
  if (!points.length) return calm;
  const hue = hueOf(points, points.length);
  // Something cut out of its picture is all worth seeing.
  if (points.length < width * height) return { ...calm, hue };

  // The background is what runs along the edges; what differs from it is the thing.
  const rim = points.filter(({ x, y }) => x < width * 0.08 || y < height * 0.08 || x >= width * 0.92 || y >= height * 0.92);
  // The middle value, not the average: an arm that comes in from one side does not change the colour of the wall.
  const [L0, a0, b0] = [middle(rim.map(({ L }) => L)), middle(rim.map(({ a }) => a)), middle(rim.map(({ b }) => b))];
  const away = (p: { L: number; a: number; b: number }) => Math.hypot(p.L - L0, 1.6 * (p.a - a0), 1.6 * (p.b - b0));
  const noise = middle(rim.map(away));
  /** How much happens around a point: the difference to its neighbours. Every point is here, row by row. */
  const rough = (x: number, y: number): number => {
    const here = points[y * width + x]!;
    let sum = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [u, v] = [x + dx, y + dy];
      if (u < 0 || v < 0 || u >= width || v >= height) continue;
      const there = points[v * width + u]!;
      sum += Math.hypot(there.L - here.L, there.a - here.a, there.b - here.b);
    }
    return Math.min(0.3, sum / 4);
  };
  const columns = new Float64Array(width);
  const rows = new Float64Array(height);
  const heavy: { x: number; y: number; weight: number }[] = [];
  let mass = 0;
  for (const p of points) {
    // A black sleeve differs from a yellow wall more than the dish does: above a limit it no longer counts, detail does.
    const weight = clamp(away(p) - noise * 1.15 - 0.02, 0, 0.2) * (0.25 + 5 * rough(p.x, p.y)) * (isHand(p) ? 0.4 : 1) * p.near ** 2;
    if (!weight) continue;
    heavy.push({ x: p.x, y: p.y, weight });
    columns[p.x]! += weight;
    rows[p.y]! += weight;
    mass += weight;
  }
  // The whole picture is one busy thing: its middle is as good as any place.
  if (mass / points.length < 0.0015) return { ...calm, hue };
  // Where the most of it lies close together: the dish, and not half the way from the dish to the elbow.
  const near = 2 * (0.17 * Math.max(width, height)) ** 2;
  let best = { x: 0.5, y: 0.5, sum: 0 };
  for (let y = Math.floor(height * 0.2); y <= height * 0.8; y += 2) {
    for (let x = Math.floor(width * 0.2); x <= width * 0.8; x += 2) {
      let sum = 0;
      for (const one of heavy) sum += one.weight * Math.exp(-((one.x - x) ** 2 + (one.y - y) ** 2) / near);
      if (sum > best.sum) best = { x: (x + 0.5) / width, y: (y + 0.5) / height, sum };
    }
  }
  const [left, right] = spanOf(columns, 0.86);
  const [top, bottom] = spanOf(rows, 0.86);
  const plain = clamp((0.14 - noise) / 0.08, 0, 1);
  const zoom = 1 + (clamp(0.7 / Math.max(right - left, bottom - top), 1, 1.8) - 1) * plain;
  return { hue, focal: { x: hundredth(best.x), y: hundredth(best.y) }, zoom: hundredth(zoom) };
}
