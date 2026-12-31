/**
 * Rubber. A thing is pulled out of the place that was touched: the corners nearest to the goal arrive first, the far
 * ones lag and overshoot, and it goes back the same way. Only `clip-path`, so what lies inside is never laid out again.
 *
 *   const skin = new Stretch(el, { from: () => box, to: () => ({ box, corner: 30 }), each: (lead) => { … } });
 *   await skin.open();   await skin.close();   skin.stir();   skin.end();
 *
 * `el` fills the room both boxes are measured in.
 */
import { boxPts, pathOf, pinPts, type Points } from '../kit/okno/shape';
import type { Box } from './body';
import { calm, clamp, lerp, onDraw, Spring, SPRINGS } from './spring';

export interface StretchOptions {
  /** What was touched. Asked again on the way back: it may have moved. */
  from(): Box;
  to(): { box: Box; corner: number };
  /** The source is a circle (a face) and not a pin. */
  round?: boolean;
  /** `lead` 0–1 and a little more: the first corner. What lies inside comes with it. */
  each?(lead: number, lag: number): void;
}

export class Stretch {
  readonly lead = new Spring(0, SPRINGS.gum);
  readonly lag = new Spring(0, SPRINGS.lag);
  #off: () => void;
  #last = '';
  #open = false;
  #settled: ((done: boolean) => void) | null = null;
  constructor(private readonly el: HTMLElement, private readonly o: StretchOptions) {
    this.#off = onDraw(this.#frame);
    el.style.visibility = 'hidden';
  }
  get isOpen(): boolean {
    return this.#open;
  }
  /** True when it has arrived, false when something turned it around. */
  open(jump = false): Promise<boolean> {
    return this.#go(true, jump);
  }
  close(): Promise<boolean> {
    return this.#go(false);
  }
  #go(open: boolean, jump = false): Promise<boolean> {
    this.#open = open;
    this.#settled?.(false);
    this.#last = '';
    if (jump) [this.lead, this.lag].forEach((spring) => spring.set(1));
    else {
      this.lead.tune(open ? SPRINGS.gum : SPRINGS.shrink).to(open ? 1 : 0);
      this.lag.tune(open ? SPRINGS.lag : SPRINGS.page).to(open ? 1 : 0);
    }
    return new Promise((resolve) => (this.#settled = resolve));
  }
  /** The goal has another size: draw it again. */
  stir(): void {
    this.#last = '';
    this.#frame();
  }
  readonly #frame = (): void => {
    const [a, b] = [this.lead.p, this.lag.p];
    const still = this.lead.still && this.lag.still;
    const key = `${a.toFixed(4)},${b.toFixed(4)},${still}`;
    if (key === this.#last) return;
    this.#last = key;
    const { el, o } = this;
    if (still && !this.#open) {
      el.style.visibility = 'hidden';
      o.each?.(0, 0);
    } else {
      const { box, corner } = o.to();
      el.style.visibility = 'visible';
      el.style.clipPath = `path('${pathOf(still || calm() ? boxPts(box, corner) : this.#between(boxPts(box, corner), a, b))}')`;
      o.each?.(still ? 1 : a, still ? 1 : b);
    }
    if (still) {
      const tell = this.#settled;
      this.#settled = null;
      tell?.(true);
    }
  };
  #between(goal: Points, a: number, b: number): Points {
    const from = this.o.from();
    const start = this.o.round ? boxPts(from, from.w / 2) : pinPts(from);
    const far = goal.map((v, i) => (i % 2 ? 0 : Math.hypot(start[i]! - v, start[i + 1]! - goal[i + 1]!)));
    const most = Math.max(1, ...far);
    return goal.map((v, i) => {
      const share = clamp(far[i - (i % 2)]! / most, 0, 1);
      return lerp(start[i]!, v, lerp(a, b, share * share));
    });
  }
  end(): void {
    this.#off();
    this.#settled?.(false);
    this.lead.stop();
    this.lag.stop();
  }
}
