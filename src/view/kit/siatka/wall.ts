/**
 * What moves the fields. Every field has a spring for each side; a new order, a new size or a finger only gives the
 * springs other targets, so any movement can be caught and turned around half way. Layout is read once per
 * arrangement, never while things move.
 */
import type { Box } from '../../motion/body';
import { calm, lerp, onDraw, Spring, SPRINGS, wake, type Feel } from '../../motion/spring';
import { zoom } from '../okno/Nazwa';
import { boxesOf, lay, plan, TAKES, widths, type Laid, type Wielkosc } from './bands';

/** What a field can do for the wall it hangs on. */
export interface Skin {
  readonly el: HTMLElement;
  /** Writes: the letters get this much room. */
  fit(w: number): void;
  /** Reads: the least height the field can have now. */
  need(): number;
  /** Writes: the size of the element at rest, and the most it is going to be drawn. */
  rest(w: number, h: number, most: { w: number; h: number }): void;
  /** `lift` 0–1: held by a finger. `lean`: pulled sideways, px. Every frame: no reading. */
  draw(now: Box, lift: number, lean: number): void;
}
/** What a field asks of whoever holds it. */
export interface Grip {
  /** `x`, `y`: how far the finger has pulled, px. */
  hold(slot: Slot, amount: number, x: number, y: number): void;
  drop(): void;
  /** The letters have changed: measure again. */
  again(): void;
}

const NAMES = ['x', 'y', 'w', 'h', 'lift', 'lean'] as const;
export class Slot {
  readonly x = new Spring(0);
  readonly y = new Spring(0);
  readonly w = new Spring(0);
  readonly h = new Spring(0);
  readonly lift = new Spring(0);
  readonly lean = new Spring(0);
  skin: Skin | null = null;
  size: Wielkosc | undefined;
  /** It already has a place. */
  placed = false;
  #drawn = '';
  #live = false;

  get box(): Box {
    return { x: this.x.p, y: this.y.p, w: this.w.p, h: this.h.p };
  }
  get still(): boolean {
    return NAMES.every((name) => this[name].still);
  }
  go(box: Box, feel: Feel): void {
    for (const side of ['x', 'y', 'w', 'h'] as const) if (this[side].t !== box[side] || !this[side].still) this[side].tune(feel).to(box[side]);
  }
  put(box: Box): void {
    for (const side of ['x', 'y', 'w', 'h'] as const) if (this[side].p !== box[side] || !this[side].still) this[side].set(box[side]);
  }
  bend(lift: number, lean: number, feel: Feel): void {
    if (this.lift.t !== lift) this.lift.tune(feel).to(lift);
    if (this.lean.t !== lean) this.lean.tune(feel).to(lean);
  }
  paint(): void {
    const { skin } = this;
    if (!skin) return;
    const now = NAMES.map((name) => this[name].p.toFixed(2)).join();
    const live = !this.still;
    if (now !== this.#drawn) {
      this.#drawn = now;
      skin.draw(this.box, this.lift.p, this.lean.p);
    }
    if (live === this.#live) return;
    this.#live = live;
    skin.el.toggleAttribute('data-live', live);
  }
  /** Draw it again even if nothing has moved: the skin has changed. */
  fresh(): void {
    this.#drawn = '';
    wake();
  }
  stop(): void {
    NAMES.forEach((name) => this[name].stop());
  }
}

/** px */
const FAR = 170;
const seenBy = (box: Box, top: number, screen: number) => box.y + top < screen + 60 && box.y + box.h + top > -60;

export class Wall implements Grip {
  slots: Slot[] = [];
  #host: HTMLElement;
  #laid: Laid[] = [];
  #W = 0;
  #asked = false;
  #off: () => void;
  #held: Slot | null = null;
  #gone = false;

  constructor(host: HTMLElement) {
    this.#host = host;
    this.#off = onDraw(() => this.slots.forEach((slot) => slot.paint()));
  }
  end(): void {
    this.#gone = true;
    this.#off();
    this.slots.forEach((slot) => slot.stop());
  }
  again = (): void => {
    if (this.#asked) return;
    this.#asked = true;
    queueMicrotask(() => {
      if (this.#asked && !this.#gone) this.arrange();
    });
  };

  /** Everybody to their place. `how`: 'jump' without a movement. */
  arrange(how: 'go' | 'jump' = 'go'): void {
    this.#asked = false;
    const { slots } = this;
    const W = this.#host.clientWidth;
    if (!W) return;
    const jump = how === 'jump' || calm();
    const top = this.#host.getBoundingClientRect().top;
    const screen = innerHeight;
    const scale = zoom();
    const bands = plan(slots.map(({ size }) => size));
    const wide = widths(bands, W);
    slots.forEach((slot, i) => slot.skin?.fit(wide[i]!));
    const needs = slots.map((slot) => slot.skin?.need() ?? 0);
    const { bands: laid, height } = lay(bands, W, (i) => needs[i]!, scale);
    this.#laid = laid;
    this.#W = W;
    this.#held = null;
    this.#host.style.height = `${height}px`;
    let turn = 0;
    boxesOf(laid, W).forEach((box, i) => {
      const slot = slots[i]!;
      const was = slot.placed ? slot.box : null;
      slot.skin?.rest(box.w, box.h, { w: Math.max(box.w, was?.w ?? 0) + TAKES.w * 3, h: Math.max(box.h, was?.h ?? 0) + TAKES.h * 4 });
      slot.skin?.el.style.setProperty('z-index', String(i + 1));
      slot.bend(0, 0, SPRINGS.release);
      const shown = seenBy(box, top, screen);
      if (!was || jump || (!shown && !seenBy(was, top, screen))) {
        slot.put(box);
        if (!was && !jump && shown) this.#enter(slot, turn++);
      } else {
        // From far away it comes from just behind the edge of the screen, or it would fly past everything.
        const near = Math.min(screen - top + 80, Math.max(-top - was.h - 80, was.y));
        if (near !== was.y) slot.y.p = near;
        // A short way may swing; after a long one it would jump over its place by a whole line of letters.
        slot.go(box, Math.hypot(box.x - was.x, box.y - near) > FAR ? SPRINGS.hold : SPRINGS.regrow);
      }
      slot.placed = true;
      slot.fresh();
      slot.paint();
    });
  }
  #enter(slot: Slot, turn: number): void {
    slot.skin?.el.animate([{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }], { duration: 420, delay: Math.min(turn, 7) * 34, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
  }

  hold(slot: Slot, amount: number, x: number, y: number): void {
    const i = this.slots.indexOf(slot);
    if (i < 0 || calm()) return;
    if (this.#held && this.#held !== slot) this.#held.bend(0, 0, SPRINGS.release);
    if (this.#held !== slot) slot.skin?.el.style.setProperty('z-index', String(this.slots.length + 1));
    this.#held = slot;
    boxesOf(this.#laid, this.#W, { i, amount, x, y }).forEach((box, k) => this.slots[k]!.go(box, SPRINGS.press));
    slot.bend(amount, x, SPRINGS.press);
  }
  drop(): void {
    const { slots } = this;
    const held = this.#held;
    if (!held) return;
    this.#held = null;
    held.skin?.el.style.setProperty('z-index', String(slots.indexOf(held) + 1));
    held.bend(0, 0, SPRINGS.release);
    boxesOf(this.#laid, this.#W).forEach((box, k) => slots[k]!.go(box, SPRINGS.release));
  }
}

/** A field that hangs alone: as big as its place, and just as elastic. */
export class Lone implements Grip {
  readonly slot = new Slot();
  #rest: Box = { x: 0, y: 0, w: 0, h: 0 };
  #off = onDraw(() => this.slot.paint());
  /** The height comes from the letters, not from outside. */
  constructor(readonly free: number | null) {}

  arrange(w: number, h: number): void {
    const { slot } = this;
    if (!w || !slot.skin) return;
    slot.skin.fit(w);
    const need = slot.skin.need();
    const high = this.free === null ? h : Math.max(this.free, need);
    this.#rest = { x: 0, y: 0, w, h: high };
    slot.skin.rest(w, high, { w: w + TAKES.w * 2, h: high + TAKES.h * 2 });
    slot.put(this.#rest);
    slot.placed = true;
    slot.fresh();
    slot.paint();
  }
  again = (): void => this.arrange(this.#rest.w, this.#rest.h);
  hold(slot: Slot, amount: number, x: number, y: number): void {
    if (calm()) return;
    const { w, h } = this.#rest;
    // Alone there is nobody to take from: it only gives way, and stretches after the finger.
    const by = { w: Math.abs(x) - amount * 5, h: Math.abs(y) - amount * 4 };
    slot.go({ x: lerp(0, -by.w, x < 0 ? 1 : x > 0 ? 0 : 0.5), y: lerp(0, -by.h, y < 0 ? 1 : y > 0 ? 0 : 0.5), w: w + by.w, h: h + by.h }, SPRINGS.press);
    slot.bend(amount, x, SPRINGS.press);
  }
  drop(): void {
    this.slot.go(this.#rest, SPRINGS.release);
    this.slot.bend(0, 0, SPRINGS.release);
  }
  end(): void {
    this.#off();
    this.slot.stop();
  }
}
