/**
 * The whole flight of a screen or a sheet, known from its first moment: every picture of it is drawn once in advance, written down as
 * keyframes of `transform` and `opacity`, and handed to the phone. The phone plays them by itself, so a script that is still busy with
 * the new screen takes no frame away. The springs go on by the clock of the film: a finger that catches it finds them where the eye does.
 */
import { springAt } from '../motion/glide';
import type { Feel, Spring } from '../motion/spring';

type Actor = HTMLElement | SVGElement;
const PROPS = ['transform', 'opacity', 'translate'] as const;
const REST = { transform: 'none', opacity: '1', translate: '0px 0px' } as const;
/** Between two pictures, and the longest film, s. */
const STEP = 1 / 60;
const LONGEST = 1.8;

export class Film {
  readonly #starts: readonly { spring: Spring; off: number; v: number; feel: Feel }[];
  readonly #players: Animation[] = [];
  readonly #length: number;

  /**
   * @param paint   draws everything for where the springs are now, on the elements themselves
   * @param arrived are they there?
   */
  constructor(springs: readonly Spring[], actors: readonly Actor[], private readonly paint: () => void, arrived: () => boolean) {
    this.#starts = springs.map((spring) => ({ spring, off: spring.p - spring.t, v: spring.v, feel: { k: spring.k, c: spring.c } }));
    const rolls = actors.map((el) => ({ el, seen: { transform: [] as string[], opacity: [] as string[], translate: [] as string[] } }));
    let last = 0;
    for (let n = 0; n * STEP < LONGEST; n++) {
      this.#put(n * STEP);
      paint();
      for (const { el, seen } of rolls) for (const prop of PROPS) seen[prop].push(el.style[prop] || REST[prop]);
      last = n;
      if (arrived()) break;
    }
    this.#length = last * STEP;
    this.#put(0);
    paint();
    if (!last) return;
    for (const { el, seen } of rolls) {
      const changes = PROPS.filter((prop) => seen[prop].some((value) => value !== seen[prop][0]));
      if (!changes.length) continue;
      this.#players.push(el.animate(Object.fromEntries(changes.map((prop) => [prop, seen[prop]])), { duration: this.#length * 1000, easing: 'linear', fill: 'both' }));
    }
  }

  #put(seconds: number): void {
    for (const { spring, off, v, feel } of this.#starts) {
      const [away, speed] = springAt(feel, off, v, seconds);
      spring.p = spring.t + away;
      spring.v = speed;
    }
  }

  /** The springs are where the film is. */
  sync(): void {
    const at = this.#players[0]?.currentTime;
    this.#put(Math.min(this.#length, typeof at === 'number' ? at / 1000 : this.#length));
    // One that has come to rest a hair too early must not stop the clock.
    for (const { spring } of this.#starts) if (spring.still && spring.p !== spring.t) spring.to(spring.t);
  }

  /** Everything stays as it looks now and can be drawn by hand again. */
  stop(): void {
    this.sync();
    this.paint();
    for (const player of this.#players) player.cancel();
  }
}
