/**
 * What moves in the menu. The dark edge belongs to the phone, from side to side; the tab you are in is a coloured door
 * that comes up through it, and the edge gives way like rubber. On the way to another tab the door goes down, the pin of
 * the sign pops out of it, rolls along the edge, presses it, and where it sinks the next door comes up. A finger may take
 * the pin and pull it along. Only `transform` and two small paths are written, React knows nothing about it.
 */
import { feel } from '../feel/feel';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS } from '../motion/spring';
import { edgePath, type Hill } from './gumEdge';
import { drop, place, text } from './intro/motion';

/** How far the open door stands out of the edge, and the dark frame around it. */
export const RISE = 12;
const RIM = 5;
const FOOT = 16;
/** The ball: its radius on the way, and under a finger. */
const BALL = 15;
const HELD = 5;
/** How deep it presses the edge, how deep a finger does. */
const SAG = 10;
const DIP = 24;
const PRESS = 3.5;
/** From here on (in tabs) the pin sinks and the door comes up. */
const LANDS = 0.24;
/** Where the first ball of the visit falls from, px above the edge. */
const FALL = 240;

interface Parts {
  bar: HTMLElement;
  edge: SVGPathElement;
  ball: HTMLElement;
  skin: SVGPathElement;
  rim: SVGPathElement;
  mark: SVGGElement;
  tabs: HTMLElement[];
  doors: HTMLElement[];
  /** What is written on a door: it stays where it is while the door moves over it. */
  words: HTMLElement[];
}

export class Menu {
  #parts: Parts | null = null;
  /** The ball, in tabs; how far it is out of the edge; how high above it; a finger holds it. */
  readonly #x = new Spring(0);
  readonly #out = new Spring(0);
  readonly #high = new Spring(0);
  readonly #held = new Spring(0);
  readonly #sag = new Spring(0);
  readonly #press = new Spring(0);
  #open: Spring[] = [];
  #at = 0;
  #lit = -1;
  #pressed = -1;
  /** The ball is on its way to `#at` and has not sunk yet. */
  #rolls = false;
  /**
   * Read once per size, never while drawing: the width, the height, the middle of every tab and half of its door.
   * The edge is 0, up is less. The tabs are equally wide as long as every word fits; a long one takes a little more.
   */
  #size: { width: number; height: number; mids: number[]; halves: number[] } = { width: 0, height: 0, mids: [], halves: [] };
  #drawn = '';
  #moves = false;

  constructor() {
    onDraw(() => this.#draw());
  }

  attach(bar: HTMLElement, at: number): () => void {
    const one = <T extends Element>(name: string) => bar.querySelector<T>(name) as T;
    const all = (name: string) => [...bar.querySelectorAll<HTMLElement>(name)];
    this.#parts = {
      bar, edge: one('.nav-edge path'), ball: one('.nav-ball'), skin: one('.nav-ball-skin'), rim: one('.nav-ball-rim'), mark: one('.nav-ball-t'),
      tabs: all('.nav-tab'), doors: all('.nav-door'), words: all('.nav-ink'),
    };
    this.#open = this.#parts.tabs.map((_, i) => new Spring(i === at ? 1 : 0, SPRINGS.gum));
    this.#lit = -1;
    this.#rest(at);
    const measure = () => {
      if (this.#parts?.bar !== bar) return;
      const boxes = this.#parts.tabs.map((tab) => [tab.offsetLeft, tab.offsetWidth] as const);
      this.#size = { width: bar.clientWidth, height: bar.clientHeight, mids: boxes.map(([left, wide]) => left + wide / 2), halves: boxes.map(([, wide]) => Math.min(wide - 6, 100) / 2) };
      this.#parts.doors.forEach((door, i) => {
        const half = this.#size.halves[i] ?? 0;
        door.style.left = `${this.#mid(i) - half}px`;
        door.style.width = `${half * 2}px`;
        for (const box of [door, this.#parts?.tabs[i]]) box?.style.setProperty('--half', `${half}px`);
      });
      bar.style.setProperty('--bar', `${this.#size.width}px`);
      this.#drawn = '';
      this.#draw();
    };
    measure();
    const sizes = new ResizeObserver(measure);
    for (const box of [bar, ...this.#parts.tabs]) sizes.observe(box);
    return () => {
      sizes.disconnect();
      if (this.#parts?.bar === bar) this.#parts = null;
    };
  }

  get tabs(): number {
    return this.#open.length;
  }

  /** Where a place counted in tabs lies, px; and the tab at a place in px, with what is between. */
  #mid(at: number): number {
    const { mids } = this.#size;
    const i = clamp(Math.floor(at), 0, Math.max(0, mids.length - 2));
    const [a = 0, b = a] = [mids[i], mids[i + 1]];
    return a + (b - a) * (at - i);
  }
  #tab(x: number): number {
    const { mids } = this.#size;
    const next = mids.findIndex((mid) => mid > x);
    const i = clamp((next < 0 ? mids.length : next) - 1, 0, Math.max(0, mids.length - 2));
    const [a = 0, b = a + 1] = [mids[i], mids[i + 1]];
    return i + (x - a) / (b - a);
  }

  /** Everything at its place, at once. */
  #rest(at: number): void {
    this.#at = at;
    this.#rolls = false;
    this.#x.set(at);
    for (const spring of [this.#out, this.#high, this.#held, this.#sag, this.#press]) spring.set(0);
    this.#open.forEach((door, i) => door.set(i === at ? 1 : 0));
    this.#light(at);
  }

  /** Rolls to a tab, and its door opens. */
  to(at: number): void {
    const there = at === this.#at && !this.#rolls && this.#out.t === 0 && this.#open[at]?.t === 1;
    // Out of the door that is open now, big enough to be seen at once.
    if (!there && this.#out.p < 0.05) {
      this.#x.set(this.#at);
      this.#out.set(0.6);
    }
    this.#at = at;
    this.#light(at);
    if (there) return;
    this.#open.forEach((door) => door.tune(SPRINGS.press).to(0));
    this.#held.tune(SPRINGS.release).to(0);
    this.#high.tune(SPRINGS.press).to(0);
    this.#out.tune(SPRINGS.pack).to(1);
    this.#sag.tune(SPRINGS.press).to(1);
    this.#x.tune(SPRINGS.choose).to(at);
    this.#rolls = true;
  }

  /** The menu comes up after the welcome or in another world: the ball falls from above, and the door it falls on opens. */
  enter(): void {
    if (calm() || !this.#parts) return;
    const at = this.#at;
    this.#open.forEach((door) => door.set(0));
    this.#x.set(at);
    this.#out.set(1);
    this.#sag.set(0);
    // Towards a place under the edge, so it hits the edge with some speed.
    this.#high.set(FALL).tune(SPRINGS.camera).to(-FALL * 0.35, -FALL * 1.2);
    this.#rolls = true;
  }

  /** The finger holds it. `x`: from the left edge of the menu, px. Returns the tab under it. */
  hold(x: number): number {
    const last = this.tabs - 1;
    const at = clamp(this.#tab(x), -0.12, last + 0.12);
    this.#pull(at);
    if (this.#held.t !== 1) this.#held.tune(SPRINGS.pop).to(1);
    const under = clamp(Math.round(at), 0, last);
    if (under !== this.#lit) {
      feel('przeskok');
      this.#light(under);
    }
    return under;
  }

  /** A screen is being pulled aside: the ball goes with it. `by` in tabs from the present one. */
  lean(by: number): void {
    const at = clamp(this.#at + by, -0.12, this.tabs - 0.88);
    const part = Math.abs(by);
    this.#rolls = false;
    this.#x.set(at);
    this.#out.set(smooth(part, 0.02, 0.3));
    this.#sag.set(smooth(part, 0.05, 0.4));
    this.#open.forEach((door, i) => door.set(i === this.#at ? 1 - smooth(part, 0, 0.35) : 0));
    this.#light(clamp(Math.round(at), 0, this.tabs - 1));
  }
  /** The finger has let go without changing anything. */
  back(): void {
    this.to(this.#at);
  }

  /** A finger is on a tab, or on none (-1): the edge gives a little under it. */
  press(at: number): void {
    if (at >= 0) this.#pressed = at;
    this.#press.tune(at >= 0 ? SPRINGS.press : SPRINGS.release).to(at >= 0 ? 1 : 0);
  }

  #pull(at: number): void {
    this.#rolls = false;
    this.#x.set(at);
    if (this.#out.t !== 1) {
      this.#out.tune(SPRINGS.pop).to(1);
      this.#sag.tune(SPRINGS.pack).to(1);
      this.#open.forEach((door) => door.tune(SPRINGS.press).to(0));
    }
  }

  #light(at: number): void {
    if (at === this.#lit) return;
    this.#lit = at;
    const parts = this.#parts;
    if (!parts) return;
    parts.tabs.forEach((tab, i) => tab.toggleAttribute('data-lit', i === at));
    // The ball is always in the colour of the door it is going to open.
    const door = parts.doors[at];
    for (const name of ['data-hue', 'data-world']) {
      const value = door?.getAttribute(name);
      if (value) parts.ball.setAttribute(name, value);
      else parts.ball.removeAttribute(name);
    }
  }
  /** The door in front has changed its colour (the screen has): so does the ball. */
  tint(): void {
    const at = this.#lit;
    this.#lit = -1;
    this.#light(at);
  }

  /** The ball has come: it sinks, the edge springs, the door comes up. */
  #land(): void {
    this.#rolls = false;
    // It goes under, not away: past zero, so it is gone before the door is through the edge.
    this.#out.tune(SPRINGS.press).to(0, -9);
    this.#sag.tune(SPRINGS.edge).to(0);
    this.#high.tune(SPRINGS.press).to(0);
    this.#open[this.#at]?.tune(SPRINGS.gum).to(1);
  }

  #draw(): void {
    const parts = this.#parts;
    const { width, height, halves } = this.#size;
    if (!parts || !width) return;
    if (this.#high.p < 0) this.#high.set(0);
    if (this.#rolls && Math.abs(this.#x.p - this.#at) < LANDS && this.#high.p < 2) {
      // Fallen from above it presses the edge first.
      if (this.#sag.p < 0.05) this.#sag.kick(26);
      this.#land();
    }
    const [x, out, high, held, sag, press] = [this.#x.p, this.#out.p, this.#high.p, this.#held.p, this.#sag.p, this.#press.p];
    const moves = held > 0 || out > 0.01 || ![this.#x, this.#out, this.#high, this.#held, this.#sag, this.#press, ...this.#open].every(({ still }) => still);
    if (moves !== this.#moves) parts.bar.toggleAttribute('data-moves', (this.#moves = moves));
    const key = [x, out, high, held, sag, press, this.#x.v, ...this.#open.map((door) => door.p)].map((v) => v.toFixed(3)).join();
    if (key === this.#drawn) return;
    this.#drawn = key;

    const hills: Hill[] = [];
    // The hollow under the ball. Where a door is coming up the door is the one that springs.
    const under = clamp(Math.round(x), 0, this.tabs - 1);
    const sunk = SAG * sag * (1 + 0.3 * held) * (1 - clamp(high / 40, 0, 1)) * (1 - clamp((this.#open[under]?.p ?? 0) * 2, 0, 1));
    parts.doors.forEach((door, i) => {
      const open = this.#open[i]?.p ?? 0;
      const give = i === this.#pressed ? press : 0;
      const shown = open > 0.004;
      door.style.visibility = shown ? 'visible' : 'hidden';
      door.toggleAttribute('data-seen', shown);
      const top = lerp(height + 4, -RISE, open) + give * PRESS;
      if (shown) {
        door.style.transform = `translateY(${top.toFixed(2)}px)`;
        if (top - RIM < 0) hills.push({ x: this.#mid(i), h: RIM - top, r: (halves[i] ?? 0) + RIM, foot: FOOT });
      }
      // The words stand still and are only dyed; a chosen one stands a little higher, one under the ball gives way with the edge.
      const lift = -3 * clamp(open, 0, 1.2) + give * PRESS + 0.6 * Math.max(0, sunk) * smooth(1 - Math.abs(x - i), 0.35, 1);
      const tab = parts.tabs[i];
      if (tab) (tab.firstElementChild as HTMLElement).style.transform = lift ? `translateY(${lift.toFixed(2)}px)` : '';
      const word = parts.words[i];
      if (word && shown) word.style.transform = `translateY(${(lift - top).toFixed(2)}px)`;
      if (give > 0 && !shown) hills.push({ x: this.#mid(i), h: -PRESS * 1.4 * give, r: 46, foot: 30 });
    });

    /* the ball: round while it rolls, a pin where it stands */
    const near = 1 - Math.abs(x - Math.round(x)) * 2;
    const calmly = 1 - clamp(Math.abs(this.#x.v) / 5, 0, 1);
    const pin = smooth(near, 0.35, 0.95) * calmly * clamp(held * 1.4, 0, 1);
    const seen = clamp(out, 0, 1.3);
    const r = (BALL + HELD * held) * lerp(0.35, 1, seen);
    if (Math.abs(sunk) > 0.05) hills.push({ x: this.#mid(x), h: -sunk, r: r + RIM, foot: DIP });
    const visible = seen > 0.3 || held > 0.3;
    parts.ball.style.visibility = visible ? 'visible' : 'hidden';
    if (visible) {
      const squeeze = clamp(this.#x.v / 160, -0.06, 0.06);
      const tip = r * (1 + 0.489 * pin);
      // Sinking it goes through the edge; standing it touches the bottom of its own hollow.
      const y = Math.max(0, sunk) - (tip + 3) * lerp(-0.4, 1, seen) - high - 5 * held;
      const long = 1 + Math.abs(squeeze) + Math.min(0.08, Math.abs(this.#high.v) / 14000);
      const flat = high > 0.5 ? place(0, 0, 1 / long, long) : place(0, 0, long, 1 / long);
      parts.ball.style.transform = `translate(${this.#mid(x).toFixed(2)}px,${y.toFixed(2)}px)`;
      parts.skin.setAttribute('d', drop(r - 2.6, pin, flat));
      parts.rim.setAttribute('d', drop(r, pin, flat));
      // One turn between two tabs: over a tab the letter always stands.
      parts.mark.setAttribute('transform', text(place(0, 0, (r / BALL) * 0.112, (r / BALL) * 0.112, (x - this.#at) * 360, 0, 0)));
    }
    parts.edge.setAttribute('d', edgePath(width, height, hills));
  }
}

export const menu = new Menu();
