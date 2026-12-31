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
/** One number of the pin: a spring, or the wish of a scene that does not have the pin just now. */
export interface Axis {
  readonly p: number;
  readonly t: number;
  readonly v: number;
  to(target: number, velocity?: number): unknown;
  set(at: number): unknown;
  kick(velocity: number): unknown;
}
/** What moves the pin and the coffee, whoever has them. */
export abstract class Grip {
  abstract readonly x: Axis;
  abstract readonly y: Axis;
  abstract readonly s: Axis;
  abstract readonly turn: Axis;
  /** The finger has it. */
  abstract readonly held: boolean;

  put({ x, y, s, turn = 0 }: Spot): void {
    // Told again to stand where it stands it does nothing, or the clock would never stop.
    for (const [axis, at] of [[this.x, x], [this.y, y], [this.s, s], [this.turn, turn]] as const) if (Math.abs(axis.p - at) > 0.01 || Math.abs(axis.t - at) > 0.01) axis.set(at);
  }
  to({ x, y, s, turn = 0 }: Spot): void {
    this.x.to(x);
    this.y.to(y);
    this.s.to(s);
    this.turn.to(turn);
  }
  /** After something that moves by itself: a new place every frame, and rest when it rests. */
  chase({ x, y, s, turn = 0 }: Spot): void {
    for (const [axis, at, least] of [[this.x, x, 0.5], [this.y, y, 0.5], [this.s, s, 0.5], [this.turn, turn, 0.2]] as const) if (Math.abs(axis.t - at) > least) axis.to(at);
  }
  /** Under a finger: at once, leaning into the way it goes. */
  follow(x: number, y: number): void {
    this.turn.to(clamp((x - this.x.p) * 2.4, -26, 26));
    this.x.set(x);
    this.y.set(y);
  }
}
export class Held extends Grip {
  readonly x = new Spring(-200, SPRINGS.hop);
  readonly y = new Spring(-200, SPRINGS.hop);
  readonly s = new Spring(84, SPRINGS.pop);
  readonly turn = new Spring(0, SPRINGS.gum);
  /** How much bigger it is under a finger. Its own number: the size a scene has asked for stays as it is. */
  readonly press = new Spring(1, SPRINGS.pop);
  held = false;
  /** The free glass. Whatever a scene asks for, the pin is seen whole. */
  glass: { left: number; top: number; right: number; bottom: number } | null = null;

  /** Its middle and width as they are painted. */
  get seen(): { x: number; y: number; w: number } {
    const w = Math.max(0, this.s.p * this.press.p);
    const { glass } = this;
    if (!glass) return { x: this.x.p, y: this.y.p, w };
    // Leaning, it takes a little more than its own width.
    const [half, high] = [(w / 2) * 1.08, ((w * PIN) / 2) * 1.05];
    return { x: clamp(this.x.p, glass.left + half, glass.right - half), y: clamp(this.y.p, glass.top + high, glass.bottom - high), w };
  }
  get box(): Box {
    const { x, y, w } = this.seen;
    return { x: x - w / 2, y: y - (w * PIN) / 2, w, h: w * PIN };
  }
}
/** What a scene gets in place of the thing itself: its orders count only while the scene is in front. Until then it is a wish, and the thing comes to it. */
class Rein implements Axis {
  want = 0;
  constructor(private real: Spring, private mine: () => boolean) {}
  get p() { return this.mine() ? this.real.p : this.want; }
  get t() { return this.mine() ? this.real.t : this.want; }
  get v() { return this.mine() ? this.real.v : 0; }
  to(target: number, velocity?: number) {
    this.want = target;
    if (this.mine()) this.real.to(target, velocity);
  }
  set(at: number) {
    this.want = at;
    if (this.mine()) this.real.set(at);
  }
  kick(velocity: number) {
    if (this.mine()) this.real.kick(velocity);
  }
}
export class Loan extends Grip {
  readonly x: Rein;
  readonly y: Rein;
  readonly s: Rein;
  readonly turn: Rein;
  constructor(private real: Held, private mine: () => boolean) {
    super();
    this.x = new Rein(real.x, mine);
    this.y = new Rein(real.y, mine);
    this.s = new Rein(real.s, mine);
    this.turn = new Rein(real.turn, mine);
  }
  get held() { return this.real.held && this.mine(); }
  /** Where the scene wants it. */
  get want(): Required<Spot> { return { x: this.x.want, y: this.y.want, s: this.s.want, turn: this.turn.want }; }
  set want({ x, y, s, turn }: Spot) { [this.x.want, this.y.want, this.s.want, this.turn.want] = [x, y, s, turn ?? 0]; }
}

/** What a scene of the guide can do. The guide gives it the finger. */
export interface Scene {
  hold(x: number, y: number): void;
  free(vx: number, vy: number): void;
  /** For somebody without a finger on the glass: it plays by itself. */
  show(): void;
  /** The next step has taken over: whatever was still to come is called off. */
  leave?(): void;
  /** Back to how it began, before the greeting takes over: how long that takes, ms. */
  rewind?(): number;
}
export interface Room { w: number; h: number; /** Under the notch, px. */ safe: number; /** Over the line at the bottom of the phone, px. */ foot?: number }
export interface SceneProps {
  room: Room;
  pin: Loan;
  /** One coffee goes through the whole evening: chosen, drunk, won, found, planned, voted for, and closed in the capsule. */
  cup: Loan;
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
  const words = { top: safe + (low ? 62 : 70), height: low ? 78 : 112 };
  const top = words.top + words.height + (low ? 6 : 14);
  const bottom = h - (low ? 108 : 112);
  return { low, words, top, bottom, middle: (top + bottom) / 2, height: bottom - top, w, h };
};
/** How high the hill of „Dalej” stands over the bottom of the glass, asleep and awake. */
export const hillOf = ({ foot = 0 }: Room) => ({ asleep: Math.max(foot, 8) + 48, awake: Math.max(foot, 8) + 66 });
