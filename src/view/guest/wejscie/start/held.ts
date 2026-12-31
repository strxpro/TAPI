/** The pin of the logo that somebody holds through the whole first evening. Every scene moves the same one. */
import { clamp, SPRINGS, Spring } from '../../../motion';
import { PIN, type Box } from '../../../kit';

export interface Spot {
  /** Its middle, px of the screen, and how wide it is. */
  x: number;
  y: number;
  s: number;
}
export class Held {
  readonly x = new Spring(-200, SPRINGS.hop);
  readonly y = new Spring(-200, SPRINGS.hop);
  readonly s = new Spring(84, SPRINGS.pop);
  readonly turn = new Spring(0, SPRINGS.gum);
  /** The finger has it. */
  held = false;

  put({ x, y, s }: Spot): void {
    this.x.set(x);
    this.y.set(y);
    this.s.set(s);
  }
  to({ x, y, s }: Spot): void {
    this.x.to(x);
    this.y.to(y);
    this.s.to(s);
    this.turn.to(0);
  }
  /** Under a finger: at once, leaning into the way it goes. */
  follow(x: number, y: number): void {
    this.turn.to(clamp((x - this.x.p) * 2.4, -26, 26));
    this.x.set(x);
    this.y.set(y);
  }
  get box(): Box {
    const w = this.s.p;
    return { x: this.x.p - w / 2, y: this.y.p - (w * PIN) / 2, w, h: w * PIN };
  }
}

/** What a scene of the guide can do. The guide gives it the finger. */
export interface Scene {
  hold(x: number, y: number): void;
  free(vx: number, vy: number): void;
  /** For somebody without a finger on the glass: it plays by itself. */
  show(): void;
}
export interface SceneProps {
  room: { w: number; h: number };
  pin: Held;
  /** In front, and it may move. */
  on: boolean;
  onDone(): void;
  ref: { current: Scene | null };
}
/** How high the bottom button and the words reach on this screen, px. */
export const stage = ({ w, h }: { w: number; h: number }) => {
  const low = h < 700;
  const words = { top: low ? 62 : 84, height: low ? 132 : 190 };
  const top = words.top + words.height + (low ? 6 : 14);
  const bottom = h - (low ? 92 : 112);
  return { low, words, top, bottom, middle: (top + bottom) / 2, height: bottom - top, w, h };
};
