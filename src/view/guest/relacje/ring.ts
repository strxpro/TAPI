/**
 * The ring of a story while the story is a window on its way: one whole around the picture, as big as the picture is now. It grows
 * with it and is gone before the window is a screen. On a canvas of its own, under the menu and the sheets.
 */
import { clamp } from '../../motion';
import { WHITE } from '../../theme';
import type { Points } from '../../kit/okno/shape';
import { outline, wayOf } from '../../kit/otoczka-path';

/** Points on all the pieces together, and on one at least: a long one must not have corners. */
const ALL = 84;
const DOTS = 24;

export interface Ring {
  /** The window it lies around, px of the canvas. */
  window: Points;
  alpha: number;
  colours: readonly string[];
  /** Seen ones are pale. */
  seen: readonly boolean[];
}

/** The outline a little outside of the window. */
function around(points: Points, out: number): Points {
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
  const [kx, ky] = [(right - left + 2 * out) / Math.max(1, right - left), (bottom - top + 2.35 * out) / Math.max(1, bottom - top)];
  return points.map((v, i) => (i % 2 ? cy + 0.17 * out + (v - cy) * ky : cx + (v - cx) * kx));
}
/** The window as the shell cuts it: `path('M… C… …Z')`. */
export function pointsOf(clip: string): Points | null {
  if (!clip.startsWith('path(')) return null;
  const found = clip.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)?.map(Number);
  return found?.length === 28 ? found : null;
}

export class RingCanvas {
  #ctx: CanvasRenderingContext2D | null = null;
  #dirty = false;
  #w = 0;
  #h = 0;
  #scale = 1;
  constructor(readonly canvas: HTMLCanvasElement) {}

  clear(): void {
    if (!this.#dirty) return;
    this.#dirty = false;
    this.#ctx?.clearRect(0, 0, this.#w, this.#h);
    this.canvas.style.visibility = 'hidden';
  }
  draw({ window, alpha, colours, seen }: Ring): void {
    if (alpha < 0.01) return this.clear();
    const ctx = this.#ready();
    const n = colours.length;
    if (!ctx || !n) return;
    ctx.clearRect(0, 0, this.#w, this.#h);
    this.#dirty = true;
    const xs = window.filter((_, i) => i % 2 === 0);
    const thick = clamp((Math.max(...xs) - Math.min(...xs)) * 0.028, 4.5, 7);
    const way = wayOf(outline(around(window, thick * 0.5 + 6)));
    const hole = n > 1 ? Math.min(0.24, (thick * 0.95) / (way.long / n)) : 0;
    const dots = Math.max(DOTS, Math.round(ALL / n));
    ctx.lineCap = ctx.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const line = new Path2D();
      for (let k = 0; k < dots; k++) {
        const [x, y] = way.at((i + hole + (k / (dots - 1)) * (1 - 2 * hole)) / n);
        if (k) line.lineTo(x, y);
        else line.moveTo(x, y);
      }
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = thick * 1.8;
      ctx.stroke(line);
      ctx.globalAlpha = alpha * (seen[i] ? 0.34 : 1);
      ctx.strokeStyle = colours[i]!;
      ctx.lineWidth = thick;
      ctx.stroke(line);
    }
    ctx.globalAlpha = 1;
    this.canvas.style.visibility = 'visible';
  }

  #ready(): CanvasRenderingContext2D | null {
    const { canvas } = this;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return null;
    const scale = Math.min(2, devicePixelRatio || 1);
    if (!this.#ctx || w !== this.#w || h !== this.#h || scale !== this.#scale) {
      [this.#w, this.#h, this.#scale] = [w, h, scale];
      [canvas.width, canvas.height] = [Math.round(w * scale), Math.round(h * scale)];
      this.#ctx = canvas.getContext('2d');
      this.#ctx?.setTransform(scale, 0, 0, scale, 0, 0);
    }
    return this.#ctx;
  }
}
