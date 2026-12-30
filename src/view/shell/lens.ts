/**
 * The glass lens of the bottom bar. It has two edges on two springs: on the way to another tab the front one runs
 * ahead and the lens stretches, then the back one catches up. Under a finger both edges are where the finger is.
 * Only `transform` is written, React knows nothing about it.
 */
import { feel } from '../feel/feel';
import { clamp, onDraw, Spring, SPRINGS } from '../motion/spring';

/** How much bigger the lens is while a finger holds it. */
const HELD = 0.09;
/** The stretch halfway between two tabs, in tabs. */
const SWELL = 0.16;

interface Parts {
  bar: HTMLElement;
  room: HTMLElement;
  lens: HTMLElement;
  left: HTMLElement;
  middle: HTMLElement;
  right: HTMLElement;
  shade: HTMLElement;
  tabs: HTMLElement[];
}

export class Lens {
  #parts: Parts | null = null;
  #from = new Spring(0);
  #to = new Spring(1);
  #hold = new Spring(0, SPRINGS.release);
  #at = 0;
  #lit = -1;
  /** One tab and the height of the lens, px: read once per size, never while drawing. */
  #step = 0;
  #cap = 0;

  constructor() {
    onDraw(() => this.#draw());
  }

  attach(bar: HTMLElement, at: number): () => void {
    const part = (name: string) => bar.querySelector<HTMLElement>(`.nav-${name}`) as HTMLElement;
    this.#parts = {
      bar, room: part('room'), lens: part('lens'), left: part('lens-l'), middle: part('lens-m'), right: part('lens-r'), shade: part('lens-shade'),
      tabs: [...bar.querySelectorAll<HTMLElement>('.nav-tab')],
    };
    this.#lit = -1;
    this.#put(at);
    const measure = () => {
      const parts = this.#parts;
      if (!parts) return;
      this.#step = parts.room.clientWidth / Math.max(1, parts.tabs.length);
      this.#cap = parts.room.clientHeight / 2;
      this.#draw();
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(bar);
    return () => {
      sizes.disconnect();
      if (this.#parts?.bar === bar) this.#parts = null;
    };
  }

  get tabs(): number {
    return this.#parts?.tabs.length ?? 0;
  }

  /** Flies to a tab. */
  to(at: number): void {
    const forward = at >= (this.#from.p + this.#to.p - 1) / 2;
    this.#at = at;
    this.#hold.tune(SPRINGS.release).to(0);
    (forward ? this.#to : this.#from).tune(SPRINGS.choose).to(at + (forward ? 1 : 0));
    (forward ? this.#from : this.#to).tune(SPRINGS.tab).to(at + (forward ? 0 : 1));
    this.#light(at);
  }

  #put(at: number): void {
    this.#at = at;
    this.#from.set(at);
    this.#to.set(at + 1);
    this.#hold.set(0);
    this.#light(at);
  }

  /** The finger holds it. `x`: from the left edge of the bar's inside, px. Returns the tab under it. */
  hold(x: number): number {
    const last = this.tabs - 1;
    const at = clamp(x / Math.max(1, this.#step) - 0.5, -0.06, last + 0.06);
    this.#place(at);
    if (this.#hold.t !== 1) this.#hold.tune(SPRINGS.press).to(1);
    const under = clamp(Math.round(at), 0, last);
    if (under !== this.#lit) {
      feel('przeskok');
      this.#light(under);
    }
    return under;
  }

  /** A screen is being pulled aside: the lens goes with it. `by` in tabs from the present one. */
  lean(by: number): void {
    const at = clamp(this.#at + by, -0.06, this.tabs - 0.94);
    this.#place(at);
    this.#light(clamp(Math.round(at), 0, this.tabs - 1));
  }
  /** The finger has let go without changing anything. */
  back(): void {
    this.to(this.#at);
  }

  #place(at: number): void {
    const between = Math.sin(Math.PI * (at - Math.floor(at)));
    this.#from.set(at - (SWELL / 2) * between);
    this.#to.set(at + 1 + (SWELL / 2) * between);
  }

  #light(at: number): void {
    if (at === this.#lit) return;
    this.#lit = at;
    this.#parts?.tabs.forEach((tab, i) => tab.toggleAttribute('data-lit', i === at));
  }

  #draw(): void {
    const parts = this.#parts;
    const step = this.#step;
    if (!parts || !step) return;
    const held = this.#hold.p;
    const from = this.#from.p * step;
    const wide = Math.max(this.#cap * 2, (this.#to.p - this.#from.p) * step);
    const cap = this.#cap;
    parts.left.style.transform = `translateX(${from}px)`;
    parts.right.style.transform = `translateX(${from + wide - cap}px)`;
    parts.middle.style.transform = `translateX(${from + cap}px) scaleX(${Math.max(0, wide - cap * 2) / 100})`;
    parts.shade.style.transform = `translateX(${from}px) scaleX(${wide / 100})`;
    // It grows around its own middle, not around the middle of the bar.
    parts.lens.style.transformOrigin = `${from + wide / 2}px 50%`;
    parts.lens.style.transform = held ? `scale(${1 + HELD * held})` : '';
    parts.bar.style.transform = held ? `translateY(${-3 * held}px) scale(${1 + 0.015 * held})` : '';
  }
}

export const lens = new Lens();
