/** Broken ice in the air: plates fall apart into splinters that fly up a little, turn and fall. One canvas, asleep when nothing flies. */
import { onTick } from '../../motion';
import type { Point } from './crack';

interface Splinter {
  /** x, y, x, y… around its own middle. */
  points: number[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  age: number;
  late: number;
  lies: boolean;
  fill: string;
  edge: string;
}
export interface ThrowOptions {
  /** Fill and edge, one pair after another; with `whole` one for each plate. */
  paints: readonly (readonly [fill: string, edge: string])[];
  /** Every plate flies, in one colour, and until it lets go it lies where it was. */
  whole?: boolean;
  /** 1 = falls out of a hand-sized window. */
  force?: number;
  /** So many times higher than wide. */
  up?: number;
  /** How long one lives, s. */
  life?: number;
  /** The further from the hit, the later it lets go, s in a px. */
  wave?: number;
}

const FALL = 1_350;

export class Splinters {
  #flying: Splinter[] = [];
  #stop: (() => void) | null = null;
  #life = 0.95;
  readonly #ratio: number;
  /** `x`, `y`: where the canvas begins, in the px of whoever throws. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly box: { x: number; y: number; w: number; h: number }) {
    this.#ratio = Math.min(window.devicePixelRatio || 1, 2);
  }

  /** Each plate is a list of its corners; `hit` is where it was struck. */
  throw(plates: readonly (readonly Point[])[], hit: Point, { paints, whole = false, force = 1, up = 1, life = 0.95, wave = 0 }: ThrowOptions): void {
    this.#life = life;
    // The same number flies out of a small hole and of a big one: a weak phone has to draw them all.
    const step = whole ? 1 : Math.max(1, Math.round(plates.length / 16));
    plates.forEach((rim, n) => {
      if (n % step || rim.length < 3) return;
      const middle = { x: rim.reduce((sum, { x }) => sum + x, 0) / rim.length, y: rim.reduce((sum, { y }) => sum + y, 0) / rim.length };
      for (let k = 0; k < rim.length; k += 2) {
        const corners = [middle, rim[k]!, rim[(k + 1) % rim.length]!, rim[(k + 2) % rim.length]!];
        const cx = corners.reduce((sum, { x }) => sum + x, 0) / 4;
        const cy = corners.reduce((sum, { y }) => sum + y, 0) / 4;
        const [ox, oy] = [cx - hit.x, cy - hit.y];
        const far = Math.hypot(ox, oy) || 1;
        const luck = ((n * 7 + k * 3) % 11) / 11;
        const [fill, edge] = paints[(whole ? n : n + k) % paints.length]!;
        this.#flying.push({
          points: corners.flatMap(({ x, y }) => [x - cx, y - cy]), x: cx, y: cy, turn: 0, age: 0, late: far * wave, lies: whole, fill, edge,
          vx: ((ox / far) * 210 + (luck - 0.5) * 130) * force, vy: ((oy / far) * 130 - 250 - luck * 210) * force * up, spin: (luck - 0.5) * 11,
        });
      }
    });
    if (!this.#stop && this.#flying.length) this.#fly();
  }

  #fly(): void {
    const { canvas, box } = this;
    const pen = canvas.getContext('2d');
    if (!pen) return;
    const ratio = this.#ratio;
    canvas.width = Math.round(box.w * ratio);
    canvas.height = Math.round(box.h * ratio);
    canvas.style.visibility = 'visible';
    const frame = (dt: number): boolean => {
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, box.w, box.h);
      const life = this.#life;
      this.#flying = this.#flying.filter((one) => one.age < life && one.y - box.y < box.h + 60);
      for (const one of this.#flying) {
        if (one.late > 0) {
          one.late -= dt;
          if (!one.lies) continue;
        } else {
          one.age += dt;
          one.vy += FALL * dt;
          one.x += one.vx * dt;
          one.y += one.vy * dt;
          one.turn += one.spin * dt;
        }
        const part = Math.max(0.05, 1 - (one.age / life) * 0.8);
        const [cos, sin] = [Math.cos(one.turn) * part * ratio, Math.sin(one.turn) * part * ratio];
        pen.setTransform(cos, sin, -sin, cos, (one.x - box.x) * ratio, (one.y - box.y) * ratio);
        pen.globalAlpha = Math.min(1, (life - one.age) * 4);
        pen.beginPath();
        for (let k = 0; k < one.points.length; k += 2) pen[k ? 'lineTo' : 'moveTo'](one.points[k]!, one.points[k + 1]!);
        pen.closePath();
        pen.fillStyle = one.fill;
        pen.fill();
        pen.lineWidth = 1.6;
        pen.lineJoin = 'round';
        pen.strokeStyle = one.edge;
        pen.stroke();
      }
      pen.globalAlpha = 1;
      if (this.#flying.length) return true;
      this.stop();
      return false;
    };
    // The ice they come from may be gone in this very frame.
    frame(0);
    this.#stop = onTick(frame);
  }

  /** At once, for whoever does not want to wait. Gives the memory of the canvas back. */
  stop(): void {
    this.#stop?.();
    this.#stop = null;
    this.#flying = [];
    this.canvas.style.visibility = 'hidden';
    this.canvas.width = this.canvas.height = 0;
  }
}
