/**
 * The paint over the prize: one small canvas that a finger wipes off. It is never read back (that would stop the graphics
 * chip at every move): how much is gone is counted on a coarse grid beside it.
 */
import { clamp } from '../../motion/spring';
import { pinPath } from '../../kit/okno/shape';

/** The longer side of the canvas, device px. Scratched edges are ragged anyway. */
const MOST = 360;
const CELL = 12;

export interface FoilColours { base: string; light: string; dark: string }
/** From, to, and how wide, px of the pin. */
export type Stroke = readonly [x0: number, y0: number, x1: number, y1: number, r: number];

/** Inside the pin of this size? The head is a circle, under it the sides run to the point. */
export function inPin(x: number, y: number, w: number, h: number): boolean {
  const r = w / 2;
  if (y <= r) return Math.hypot(x - r, y - r) <= r;
  return Math.abs(x - r) <= r * (1 - ((y - r) / (h - r)) ** 1.7);
}

/** How much of a pin is scratched off, without looking at a single pixel. */
export class Share {
  #cells = new Map<number, boolean>();
  #gone = 0;
  #cols: number;
  constructor(readonly w: number, readonly h: number) {
    this.#cols = Math.ceil(w / CELL);
    for (let y = 0; y * CELL < h; y++) for (let x = 0; x < this.#cols; x++) if (inPin((x + 0.5) * CELL, (y + 0.5) * CELL, w, h)) this.#cells.set(y * this.#cols + x, false);
  }
  add([x0, y0, x1, y1, r]: Stroke): number {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const long = dx * dx + dy * dy;
    const [left, right] = [Math.floor((Math.min(x0, x1) - r) / CELL), Math.floor((Math.max(x0, x1) + r) / CELL)];
    const [top, bottom] = [Math.floor((Math.min(y0, y1) - r) / CELL), Math.floor((Math.max(y0, y1) + r) / CELL)];
    for (let cy = Math.max(0, top); cy <= bottom; cy++) for (let cx = Math.max(0, left); cx <= Math.min(right, this.#cols - 1); cx++) {
      const key = cy * this.#cols + cx;
      if (this.#cells.get(key) !== false) continue;
      const [px, py] = [(cx + 0.5) * CELL, (cy + 0.5) * CELL];
      const t = long ? clamp(((px - x0) * dx + (py - y0) * dy) / long, 0, 1) : 0;
      if (Math.hypot(px - x0 - dx * t, py - y0 - dy * t) > r) continue;
      this.#cells.set(key, true);
      this.#gone++;
    }
    return this.#gone / this.#cells.size;
  }
}

export class Foil {
  #ctx: CanvasRenderingContext2D | null;
  constructor(readonly canvas: HTMLCanvasElement, readonly w: number, readonly h: number) {
    const k = Math.min(MOST / h, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    this.#ctx = canvas.getContext('2d');
    this.#ctx?.scale(canvas.width / w, canvas.height / h);
  }
  /** A pin full of small pins, with two bands of light across it. */
  paint({ base, light, dark }: FoilColours, done: readonly Stroke[]): void {
    const [c, w, h] = [this.#ctx, this.w, this.h];
    if (!c) return;
    const shape = new Path2D(pinPath(w, h));
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, h);
    c.save();
    c.fillStyle = base;
    c.fill(shape);
    c.clip(shape);
    c.fillStyle = light;
    c.globalAlpha = 0.5;
    const step = w / 7;
    const small = new Path2D(pinPath(step * 0.42));
    for (let row = -1; row * step * 0.9 < h; row++) for (let col = -1; col < 8; col++) {
      c.save();
      c.translate((col + (row % 2 ? 0.5 : 0)) * step + step * 0.29, row * step * 0.9 + step * 0.2);
      c.fill(small);
      c.restore();
    }
    c.globalAlpha = 0.34;
    for (const [at, wide] of [[0.1, 0.16], [0.34, 0.05]] as const) {
      c.beginPath();
      c.moveTo(w * (at + 0.42), 0);
      c.lineTo(w * (at + 0.42 + wide), 0);
      c.lineTo(w * (at + wide - 0.14), h);
      c.lineTo(w * (at - 0.14), h);
      c.fill();
    }
    c.globalAlpha = 0.16;
    c.strokeStyle = dark;
    c.lineWidth = w * 0.05;
    c.stroke(shape);
    c.restore();
    for (const stroke of done) this.scratch(stroke);
  }
  scratch([x0, y0, x1, y1, r]: Stroke): void {
    const c = this.#ctx;
    if (!c) return;
    c.globalCompositeOperation = 'destination-out';
    c.lineCap = 'round';
    c.lineWidth = r * 1.7;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
    // A nail leaves no clean edge.
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const [turn, far] = [Math.random() * Math.PI * 2, r * (0.72 + Math.random() * 0.34)];
      const [x, y] = [x1 + Math.cos(turn) * far, y1 + Math.sin(turn) * far];
      c.moveTo(x, y);
      c.arc(x, y, r * (0.1 + Math.random() * 0.2), 0, Math.PI * 2);
    }
    c.fill();
  }
  /** iOS keeps the memory of a canvas until its size is nothing. */
  free(): void {
    this.canvas.width = this.canvas.height = 0;
    this.#ctx = null;
  }
}

/** Somebody has started already: this is how one sees that it comes off. */
export const firstScratch = (w: number): Stroke[] => {
  const points = [[0.58, 0.17], [0.76, 0.21], [0.62, 0.28], [0.84, 0.32], [0.7, 0.4], [0.87, 0.43]] as const;
  return points.slice(1).map(([x, y], i) => [points[i]![0] * w, points[i]![1] * w, x * w, y * w, w * 0.036] as const);
};
