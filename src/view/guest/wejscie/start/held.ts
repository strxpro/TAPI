/** The pin of the logo on the greeting: the dot over the „i”, which a finger may pull. */
import { clamp, SPRINGS, Spring } from '../../../motion';

export interface Spot {
  /** Its middle, px of the screen, and how wide it is. */
  x: number;
  y: number;
  s: number;
  turn?: number;
}
export class Held {
  readonly x = new Spring(-200, SPRINGS.hop);
  readonly y = new Spring(-200, SPRINGS.hop);
  readonly s = new Spring(84, SPRINGS.pop);
  readonly turn = new Spring(0, SPRINGS.gum);

  put({ x, y, s, turn = 0 }: Spot): void {
    for (const [axis, at] of [[this.x, x], [this.y, y], [this.s, s], [this.turn, turn]] as const) axis.set(at);
  }
  to({ x, y, s, turn = 0 }: Spot): void {
    this.x.to(x);
    this.y.to(y);
    this.s.to(s);
    this.turn.to(turn);
  }
  /** Under a finger: at once, leaning into the way it goes. */
  follow(x: number, y: number): void {
    this.turn.to(clamp((x - this.x.p) * 2.4, -26, 26));
    this.x.set(x);
    this.y.set(y);
  }
  get still(): boolean {
    return this.x.still && this.y.still && this.s.still && this.turn.still;
  }
}
