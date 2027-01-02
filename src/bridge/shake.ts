/** Is somebody shaking the phone? Read from its acceleration in g, the same rule on the phone and in a browser. */

/** How often to ask the sensor, ms. A hand turns round about every 100 ms. */
export const SHAKE_EVERY = 32;
/** Weaker than this it is a walk, a bus or a phone put down. */
const STRONG = 0.85;
/** As hard as anybody shakes. */
const HARDEST = 3.2;
/** So many turns back and forth, within so long. */
const TURNS = 3;
const WITHIN = 700;
/** Closer than this it is one knock that rings on. */
const RINGING = 45;
/** One shake is one: what is left of it says nothing more. */
const REST = 900;
/** How much of gravity is learned anew with every reading. */
const LEARNS = 0.08;

interface Force { x: number; y: number; z: number }

export class ShakeMeter {
  #gravity: Force | null = null;
  /** The last strong push and its moment. */
  #push: (Force & { at: number }) | null = null;
  #turns: number[] = [];
  #peak = 0;
  #quietUntil = -Infinity;

  /** One reading, with gravity in it. Answers with the force 0–1 in the moment a shake is complete. */
  read({ x, y, z }: Force, now: number): number | null {
    const g = (this.#gravity ??= { x, y, z });
    for (const [axis, value] of [['x', x], ['y', y], ['z', z]] as const) g[axis] += (value - g[axis]) * LEARNS;
    const push = { x: x - g.x, y: y - g.y, z: z - g.z };
    const force = Math.hypot(push.x, push.y, push.z);
    if (now < this.#quietUntil || force < STRONG) return null;

    const last = this.#push;
    if (!last || now - last.at > WITHIN) {
      this.#push = { ...push, at: now };
      this.#turns = [];
      this.#peak = force;
      return null;
    }
    this.#peak = Math.max(this.#peak, force);
    const back = push.x * last.x + push.y * last.y + push.z * last.z < 0;
    if (!back || now - last.at < RINGING) return null;
    this.#push = { ...push, at: now };
    this.#turns = [...this.#turns.filter((at) => now - at < WITHIN), now];
    if (this.#turns.length < TURNS) return null;
    const answer = Math.min(1, Math.max(0.1, (this.#peak - STRONG) / (HARDEST - STRONG)));
    this.#push = null;
    this.#turns = [];
    this.#quietUntil = now + REST;
    return answer;
  }
}
