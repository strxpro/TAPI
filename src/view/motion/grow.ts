/**
 * One object grows into the next screen and follows the finger back. No React: give it where home is and
 * draw what it says.
 *
 *   const grow = new Grow({ home: () => box, room: () => box, onDraw(box, part) {…}, onOpen, onClosed });
 *   grow.open();  grow.grab(x, y);  grow.drag(x, y);  grow.drop(vx, vy);  grow.close();
 */
import type { Box } from './body';
import { feel } from '../feel/feel';
import { clamp, onDraw, Spring, SPRINGS, wake, type Feel } from './spring';

export interface GrowOptions {
  /** Where it comes from. Asked again on the way back: the list may have moved. */
  home(): Box;
  /** Where it goes: usually the whole screen. */
  room(): Box;
  /** `part` 0 = home, 1 = open. */
  onDraw(box: Box, part: number): void;
  onOpen?(): void;
  /** Has decided to go back. */
  onClose?(): void;
  onClosed?(): void;
  feel?: Feel;
}

interface Held {
  x: number;
  y: number;
  /** Where inside the object the finger is, 0–1. */
  gx: number;
  w: number;
  h: number;
  top: number;
  dy: number;
  far: boolean;
}

export class Grow {
  readonly s = { x: new Spring(0), y: new Spring(0), w: new Spring(0), h: new Spring(0) };
  active = false;
  isOpen = false;
  #held: Held | null = null;
  #announced = false;
  #off: (() => void) | null = null;

  constructor(private readonly o: GrowOptions) {}

  get part(): number {
    const home = this.o.home().h;
    const room = this.o.room().h;
    return room === home ? 1 : clamp((this.s.h.p - home) / (room - home), 0, 1);
  }
  get box(): Box {
    return { x: this.s.x.p, y: this.s.y.p, w: Math.max(4, this.s.w.p), h: Math.max(4, this.s.h.p) };
  }

  /** Also turns around one that is closing. */
  open(): void {
    if (!this.active) this.#put(this.o.home());
    this.#start();
    this.isOpen = true;
    this.#aim(this.o.room(), this.o.feel ?? SPRINGS.grow);
  }
  /** Is open already, without a movement. */
  opened(): void {
    this.#put(this.o.room());
    this.#start();
    this.isOpen = this.#announced = true;
  }
  close(velocity?: { x: number; y: number }): void {
    if (!this.active) return;
    this.isOpen = false;
    this.#held = null;
    this.#aim(this.o.home(), velocity ? SPRINGS.fling : SPRINGS.shrink, velocity);
    feel('rozped');
    this.o.onClose?.();
  }
  /** A finger took it. Works at any moment, also in flight. */
  grab(x: number, y: number): void {
    const { s } = this;
    this.#held = { x, y, gx: (x - s.x.p) / (s.w.p || 1), w: s.w.p, h: s.h.p, top: s.y.p, dy: 0, far: false };
    for (const spring of Object.values(s)) spring.set(spring.p);
  }
  drag(x: number, y: number): void {
    const held = this.#held;
    if (!held) return;
    const dy = y - held.y;
    const down = Math.max(0, dy);
    const give = 1 - 1 / (1 + down / 420);
    const w = held.w * (1 - 0.42 * give);
    held.dy = dy;
    this.s.w.set(w);
    this.s.h.set(held.h * (1 - 0.62 * give));
    this.s.x.set(x - held.gx * w);
    this.s.y.set(held.top + (dy < 0 ? dy * 0.12 : down));
    const far = down > 130;
    if (far !== held.far) {
      held.far = far;
      feel(far ? 'prog' : 'przeskok');
    }
  }
  /** Speed in px/s. */
  drop(vx: number, vy: number): 'close' | 'stay' {
    const held = this.#held;
    if (!held) return 'stay';
    this.#held = null;
    if (held.dy > 0 && held.dy + vy * 0.16 > 150 && vy > -200) {
      this.close({ x: vx, y: vy });
      return 'close';
    }
    this.isOpen = true;
    this.#aim(this.o.room(), SPRINGS.regrow, { x: vx, y: vy });
    return 'stay';
  }
  destroy(): void {
    this.active = false;
    this.#off?.();
    this.#off = null;
    for (const spring of Object.values(this.s)) spring.stop();
  }

  #put(box: Box): void {
    for (const key of ['x', 'y', 'w', 'h'] as const) this.s[key].set(box[key]);
  }
  #aim(box: Box, feel: Feel, velocity?: { x: number; y: number }): void {
    for (const key of ['x', 'y', 'w', 'h'] as const) this.s[key].tune(feel);
    this.s.x.to(box.x, velocity?.x);
    this.s.y.to(box.y, velocity?.y);
    this.s.w.to(box.w);
    this.s.h.to(box.h);
  }
  #start(): void {
    if (this.active) return;
    this.active = true;
    this.#announced = false;
    this.#off = onDraw(() => this.#frame());
    wake();
  }
  #frame(): void {
    if (!this.active) return;
    const { s } = this;
    if (!this.#held && !this.isOpen) {
      const home = this.o.home();
      const keys = ['x', 'y', 'w', 'h'] as const;
      for (const key of keys) s[key].t = home[key];
      if (keys.every((key) => Math.abs(s[key].p - home[key]) < 0.8 && Math.abs(s[key].v) < 14)) {
        this.destroy();
        this.o.onDraw(home, 0);
        this.o.onClosed?.();
        return;
      }
    }
    const { part } = this;
    this.o.onDraw(this.box, part);
    if (this.isOpen && !this.#held && part > 0.985 && !this.#announced) {
      this.#announced = true;
      this.o.onOpen?.();
    }
    if (part < 0.9) this.#announced = false;
  }
}
