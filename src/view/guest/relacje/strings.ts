/**
 * The pieces of the ring and the lines of the time are the same strings. On one canvas over the whole screen they come off the
 * outline of a window, straighten and lie down as the bars, and curl back into the outline when the window closes.
 */
import { clamp, lerp, smooth } from '../../motion';
import { WHITE } from '../../theme';
import type { Points } from '../../kit/okno/shape';
import { outline, wayOf } from '../../kit/otoczka-path';

/** Points on one string, and on all of them together at least: one long one must not have corners. */
const DOTS = 24;
const ALL = 84;
/** The ring begins on the shoulder. Before it opens it turns, so that the ends part at the point below and nothing crosses. */
const POINT = 0.31;
/** Strings do not move all at once: the next one leaves a little later. */
const LATER = 0.22;

export interface Bars {
  x: number;
  y: number;
  w: number;
  gap: number;
  high: number;
}
export interface Cord {
  /** The window it lies around, px of the canvas. */
  window: Points;
  /** 0 around the window, 1 the lines of the time. */
  part: number;
  colours: readonly string[];
  /** Seen ones are pale around the window. */
  seen: readonly boolean[];
  /** How much of each line is full, 0–1. */
  full(i: number): number;
  bars: Bars;
  /** The colour of the lines. */
  ink: string;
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

export class Strings {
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
  draw({ window, part, colours, seen, full, bars, ink }: Cord): void {
    const ctx = this.#ready();
    const n = colours.length;
    if (!ctx || !n) return;
    ctx.clearRect(0, 0, this.#w, this.#h);
    this.#dirty = true;
    const width = Math.max(...window.filter((_, i) => i % 2 === 0)) - Math.min(...window.filter((_, i) => i % 2 === 0));
    const thick = clamp(width * 0.028, 4.5, 7);
    const way = wayOf(outline(around(window, thick * 0.5 + 6)));
    const hole = n > 1 ? Math.min(0.24, (thick * 0.95) / (way.long / n)) : 0;
    const long = (bars.w - bars.gap * (n - 1)) / n;
    const y = bars.y + bars.high / 2;
    const dots = Math.max(DOTS, Math.round(ALL / n));
    const turned = POINT * smooth(part, 0, 0.45);
    const lines: { path: Path2D; m: number; i: number }[] = [];
    for (let i = 0; i < n; i++) {
      const late = n > 1 ? (i / (n - 1)) * LATER : 0;
      const m = smooth(part, 0.1 + late, 1 - LATER + late);
      const line = new Path2D();
      const from = bars.x + i * (long + bars.gap) + bars.high / 2;
      for (let k = 0; k < dots; k++) {
        const along = k / (dots - 1);
        const [ax, ay] = way.at(((i + hole + along * (1 - 2 * hole)) / n + turned) % 1);
        // The middle goes ahead, the ends swing after it.
        const own = clamp(m * 1.25 - Math.abs(along - 0.5) * 0.5 * (1 - m), 0, 1);
        const [px, py] = [lerp(ax, from + along * (long - bars.high), own), lerp(ay, y, own)];
        if (k) line.lineTo(px, py);
        else line.moveTo(px, py);
      }
      lines.push({ path: line, m, i });
    }
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const { path: line, m, i } of lines) {
      const wide = lerp(thick, bars.high, m);
      const ring = 1 - smooth(m, 0.55, 1);
      if (ring > 0.01) {
        ctx.globalAlpha = ring;
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = wide * 1.8;
        ctx.stroke(line);
        ctx.globalAlpha = ring * (seen[i] ? 0.34 : 1);
        ctx.strokeStyle = colours[i]!;
        ctx.lineWidth = wide;
        ctx.stroke(line);
      }
      if (ring < 0.99) {
        ctx.globalAlpha = (1 - ring) * lerp(0.34, 1, full(i));
        ctx.strokeStyle = ink;
        ctx.lineWidth = wide;
        ctx.stroke(line);
      }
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
