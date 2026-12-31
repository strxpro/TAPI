/** The pin of the logo that somebody holds through the whole first evening. Every scene moves the same one. */
import { clamp, SPRINGS, Spring } from '../../../motion';
import { PIN, type Box } from '../../../kit';

export interface Spot {
  /** Its middle, px of the screen, and how wide it is. */
  x: number;
  y: number;
  s: number;
  turn?: number;
}
/** A thing on its way between the greeting and the guide, and the size of the glass it was measured on. */
export interface Flight extends Spot { room: { w: number; h: number } }
export class Held {
  readonly x = new Spring(-200, SPRINGS.hop);
  readonly y = new Spring(-200, SPRINGS.hop);
  readonly s = new Spring(84, SPRINGS.pop);
  readonly turn = new Spring(0, SPRINGS.gum);
  /** The finger has it. */
  held = false;

  put({ x, y, s, turn = 0 }: Spot): void {
    this.x.set(x);
    this.y.set(y);
    this.s.set(s);
    this.turn.set(turn);
  }
  to({ x, y, s, turn = 0 }: Spot): void {
    this.x.to(x);
    this.y.to(y);
    this.s.to(s);
    this.turn.to(turn);
  }
  /** After something that moves by itself: a new place every frame, and rest when it rests. */
  chase({ x, y, s, turn = 0 }: Spot): void {
    for (const [spring, at, least] of [[this.x, x, 0.5], [this.y, y, 0.5], [this.s, s, 0.5], [this.turn, turn, 0.2]] as const) if (Math.abs(spring.t - at) > least) spring.to(at);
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
  /** Back to how it began, before the greeting takes over: how long that takes, ms. */
  rewind?(): number;
}
export interface Room { w: number; h: number; /** Under the notch, px. */ safe: number }
export interface SceneProps {
  room: Room;
  pin: Held;
  /** One coffee goes through the whole evening: chosen, drunk, won, found, planned, voted for, and closed in the capsule. */
  cup: Held;
  /** In front, and it may move. */
  on: boolean;
  onDone(): void;
  ref: { current: Scene | null };
  /** The thing on the door that was opened: it flies in from there. */
  thing?: Spot | null;
}
/** How high the bottom button and the words reach on this screen, px. */
export const stage = ({ w, h, safe }: Room) => {
  const low = h < 700;
  const words = { top: safe + 56, height: low ? 84 : 118 };
  const top = words.top + words.height + (low ? 6 : 14);
  const bottom = h - (low ? 108 : 112);
  return { low, words, top, bottom, middle: (top + bottom) / 2, height: bottom - top, w, h };
};
