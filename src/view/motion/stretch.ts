/**
 * Rubber. A sheet of paper is pulled out of the place that was touched: the edges nearest to the goal arrive first, the far ones lag
 * and overshoot, and it goes back the same way. Only `transform`: the paper is drawn once and the phone stretches the picture, what
 * lies on it comes up by itself (`each`).
 *
 *   const rubber = new Stretch(paper, { from: () => box, to: () => ({ box, corner: 30 }), each: (lead) => { … } });
 *   await rubber.open();   await rubber.close();   rubber.stir();   rubber.end();
 *
 * `paper` is an empty thing with a colour in the corner of the room both boxes are measured in.
 */
import type { Box } from './body';
import { calm, lerp, onDraw, Spring, SPRINGS } from './spring';
import { move } from './lift';

export interface StretchOptions {
  /** What was touched. Asked again on the way back: it may have moved. */
  from(): Box;
  to(): { box: Box; corner: number };
  /** `lead` 0–1 and a little more: the first edge. What lies on the paper comes with it. */
  each?(lead: number, lag: number): void;
  /** It has arrived (then it may be exchanged for the thing itself), or has started again. */
  stands?(still: boolean): void;
}

export class Stretch {
  readonly lead = new Spring(0, SPRINGS.gum);
  readonly lag = new Spring(0, SPRINGS.lag);
  #off: () => void;
  #last = '';
  #open = false;
  #stood = false;
  #settled: ((done: boolean) => void) | null = null;
  constructor(private readonly paper: HTMLElement, private readonly o: StretchOptions) {
    this.#off = onDraw(this.#frame);
    paper.style.visibility = 'hidden';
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
    const { paper, o } = this;
    const stands = still && this.#open;
    if (stands !== this.#stood) o.stands?.((this.#stood = stands));
    paper.style.visibility = still ? 'hidden' : '';
    if (!still) {
      const { box, corner } = o.to();
      const [wide, tall, round] = [`${box.w}px`, `${box.h}px`, `${corner}px`];
      if (paper.style.width !== wide) paper.style.width = wide;
      if (paper.style.height !== tall) paper.style.height = tall;
      if (paper.style.borderRadius !== round) paper.style.borderRadius = round;
      const at = calm() ? box : this.#between(box, a, b);
      move(paper, `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) scale(${(at.w / box.w).toFixed(4)},${(at.h / box.h).toFixed(4)})`);
    }
    o.each?.(stands ? 1 : still ? 0 : a, stands ? 1 : still ? 0 : b);
    if (still) {
      const tell = this.#settled;
      this.#settled = null;
      tell?.(true);
    }
  };
  /** The farther an edge has to go, the more it lags. */
  #between(goal: Box, a: number, b: number): Box {
    const from = this.o.from();
    const start = [from.x, from.y, from.x + from.w, from.y + from.h] as const;
    const end = [goal.x, goal.y, goal.x + goal.w, goal.y + goal.h] as const;
    const far = end.map((v, i) => Math.abs(v - start[i]!));
    const most = Math.max(1, ...far);
    const [x, y, right, low] = end.map((v, i) => lerp(start[i]!, v, lerp(a, b, (far[i]! / most) ** 2))) as [number, number, number, number];
    return { x, y, w: Math.max(1, right - x), h: Math.max(1, low - y) };
  }
  end(): void {
    this.#off();
    this.#settled?.(false);
    this.lead.stop();
    this.lag.stop();
  }
}
