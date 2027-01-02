/** The small pin inside, when the phone is shaken: it flies from wall to wall and knocks the paint off from within. */
export interface Hit { x: number; y: number; /** 0 to 1 */ hard: number }

/** After the last shake it flies this long, then it comes back to the middle. */
const FLIES_S = 0.85;
const FASTEST = 2_400;

export class Rattle {
  x = 0;
  y = 0;
  turn = 0;
  #vx = 0;
  #vy = 0;
  #left = 0;
  /** `reach`: how far from the middle it can go, px. */
  constructor(readonly reach: number, readonly onHit: (hit: Hit) => void, readonly chance: () => number = Math.random) {}

  shake(force: number): void {
    // Away from where it is, a little aside: never the same way twice.
    const way = (this.x || this.y ? Math.atan2(-this.y, -this.x) : this.chance() * Math.PI * 2) + (this.chance() - 0.5) * 1.5;
    const speed = Math.min(FASTEST, 1_100 + 1_100 * force);
    this.#vx = Math.cos(way) * speed;
    this.#vy = Math.sin(way) * speed;
    this.#left = FLIES_S;
  }
  /** One frame. `false` when it rests in the middle again. */
  step(dt: number): boolean {
    if (this.#left > 0) {
      this.#left -= dt;
      // In small steps: at this speed it would be through the wall in one.
      for (let i = 0; i < 4; i++) this.#fly(dt / 4);
    } else {
      this.#vx += (-260 * this.x - 24 * this.#vx) * dt;
      this.#vy += (-260 * this.y - 24 * this.#vy) * dt;
      this.x += this.#vx * dt;
      this.y += this.#vy * dt;
      if (Math.hypot(this.x, this.y) < 0.4 && Math.hypot(this.#vx, this.#vy) < 4) {
        this.x = this.y = this.turn = this.#vx = this.#vy = 0;
        return false;
      }
    }
    this.turn += (this.x * 0.32 - this.turn) * Math.min(1, dt * 14);
    return true;
  }
  #fly(dt: number): void {
    this.x += this.#vx * dt;
    this.y += this.#vy * dt;
    const far = Math.hypot(this.x, this.y);
    if (far > this.reach) {
      const [nx, ny] = [this.x / far, this.y / far];
      const into = this.#vx * nx + this.#vy * ny;
      this.x = nx * this.reach;
      this.y = ny * this.reach;
      if (into > 0) {
        this.#vx -= 1.74 * into * nx;
        this.#vy -= 1.74 * into * ny;
        if (into > 160) this.onHit({ x: nx, y: ny, hard: Math.min(1, into / FASTEST) });
      }
    }
    const slows = Math.exp(-1.1 * dt);
    this.#vx *= slows;
    this.#vy *= slows;
  }
}
