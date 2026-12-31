import { feel } from './feel';

/**
 * What a finger feels that pulls a row from one thing to the next: the place from which letting go changes it, the way
 * back, and the end where nothing follows. `begin()` when it takes hold, `move()` in every step.
 */
export class PullFeel {
  #side = 0;
  #end = false;
  begin(): void {
    this.#side = 0;
    this.#end = false;
  }
  /** `by`: how far, counted in things. `enough`: from here it changes. `end`: nothing lies that way. */
  move(by: number, enough: number, end = false): void {
    const side = end || Math.abs(by) < enough ? 0 : Math.sign(by);
    if (side !== this.#side) feel(side ? 'prog' : 'przeskok');
    this.#side = side;
    if (end && !this.#end) feel('kres');
    this.#end = end;
  }
}
