/** Fields that share one length. The one that is held or chosen takes from the others, the nearest give the most. */
import { calm, onDraw, Spring, SPRINGS } from './spring';

export interface StripPlan {
  /** All the room there is, px. */
  total: number;
  /** How wide each field would like to be. */
  wish: readonly number[];
  /** Narrower than this it cannot say what it says. */
  least: readonly number[];
  /** Which one is big, -1 = none, and at least how big. */
  at: number;
  big: number;
}

/** Widths that fill `total` exactly. Nobody goes below `least` while there is room for all of them. */
export function shareOut({ total, wish, least, at, big }: StripPlan): number[] {
  const n = wish.length;
  if (!n) return [];
  const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
  const floor = sum(least);
  // Too little for everybody: all get smaller together.
  if (floor >= total) return least.map((v) => (v / floor) * total);
  const scale = total / sum(wish);
  const even = wish.map((v) => v * scale);
  const others = (skip: number) => sum(least.filter((_, i) => i !== skip));
  const chosen = at < 0 ? -1 : Math.min(total - others(at), Math.max(even[at]!, big));
  const give = even.map((v, i) => (i === at ? 0 : at < 0 ? v : v * (1 - 0.3 * Math.exp(-(Math.abs(i - at) - 1) / 1.6))));
  const poor = new Set<number>();
  // Whoever would fall below its least gets exactly that; the rest is shared again among the others.
  for (;;) {
    const left = total - (at < 0 ? 0 : chosen) - sum(least.filter((_, i) => poor.has(i)));
    const rest = sum(give.filter((_, i) => i !== at && !poor.has(i))) || 1;
    const out = give.map((v, i) => (i === at ? chosen : poor.has(i) ? least[i]! : (v / rest) * left));
    const more = out.flatMap((v, i) => (i !== at && !poor.has(i) && v < least[i]! - 0.01 ? [i] : []));
    if (!more.length || poor.size + more.length >= n - (at < 0 ? 0 : 1)) return out;
    more.forEach((i) => poor.add(i));
  }
}

/** The springs of a row. `draw` gets the left edges and the widths, only in frames when something moves. */
export class Strip {
  readonly #w: Spring[] = [];
  #off: (() => void) | null = null;
  #last = '';
  constructor(private readonly draw: (x: number[], w: number[]) => void) {}
  /** Where the fields should be. `jump`: at once, for the first time and a new size of the phone. */
  to(widths: readonly number[], jump = false): void {
    const fresh = this.#w.length !== widths.length;
    if (fresh) {
      this.#w.forEach((spring) => spring.stop());
      this.#w.splice(0, Infinity, ...widths.map((v) => new Spring(v, SPRINGS.gum)));
    }
    this.#off ??= onDraw(this.#frame);
    widths.forEach((v, i) => (jump || fresh || calm() ? this.#w[i]!.set(v) : this.#w[i]!.to(v)));
    if (jump || fresh || calm()) this.#frame();
  }
  /** Which field is under this point now. */
  at(x: number): number {
    let edge = 0;
    for (let i = 0; i < this.#w.length; i++) if (x < (edge += this.#w[i]!.p)) return i;
    return this.#w.length - 1;
  }
  /** Where they are now: after a new layout of the page the same picture is drawn again. */
  again(): void {
    this.#last = '';
    this.#frame();
  }
  readonly #frame = (): void => {
    const w = this.#w.map((spring) => spring.p);
    const key = w.map((v) => v.toFixed(2)).join();
    if (key === this.#last) return;
    this.#last = key;
    let edge = 0;
    this.draw(w.map((v) => (edge += v) - v), w);
  };
  end(): void {
    this.#off?.();
    this.#off = null;
    this.#w.forEach((spring) => spring.stop());
  }
}
