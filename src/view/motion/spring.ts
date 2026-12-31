/**
 * One clock for everything that moves. A spring carries its position and its speed, so a new target or a
 * finger can take over at any moment and the movement goes on from there. The clock stops when all is still.
 */
export interface Feel {
  k: number;
  c: number;
}

/** Stiffness / damping, mass 1. The table in docs/DESIGN.md. */
export const SPRINGS = {
  /** A screen grows out of what was touched, and goes back into it. */
  grow: { k: 170, c: 23 },
  shrink: { k: 210, c: 26 },
  /** Calm journeys. */
  page: { k: 210, c: 27 },
  /** Windows, tables and cards thrown sideways. */
  swipe: { k: 190, c: 26 },
  camera: { k: 90, c: 18.5 },
  /** A chair, a tick, a sticker. */
  pop: { k: 420, c: 21 },
  /** Fields that give way, the first corner of a stretched thing; `lag` is its last corner. */
  gum: { k: 240, c: 15.5 },
  lag: { k: 120, c: 13 },
  /** Back to where it was. */
  snap: { k: 340, c: 30 },
  soft: { k: 120, c: 20 },
  /** Small things go away. */
  press: { k: 620, c: 30 },
  hop: { k: 300, c: 19 },
  // For a finger on a field and the grid, tuned with them.
  release: { k: 620, c: 17 },
  pack: { k: 420, c: 24 },
  choose: { k: 320, c: 22 },
  regrow: { k: 300, c: 26 },
  fling: { k: 270, c: 25 },
  flood: { k: 185, c: 23 },
  tap: { k: 210, c: 25 },
  code: { k: 240, c: 24 },
  tab: { k: 230, c: 25 },
  decide: { k: 250, c: 25 },
  recoil: { k: 420, c: 20 },
  edge: { k: 460, c: 11 },
  hold: { k: 260, c: 30 },
} as const satisfies Record<string, Feel>;
export type SpringName = keyof typeof SPRINGS;

export const HOLD_MS = 1150;

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** The person asked the phone for less motion: things change places at once and only fade. */
export const calm = (): boolean => query?.matches ?? false;

const moving = new Set<Spring>();
const tickers = new Set<(dt: number, now: number) => boolean | void>();
const drawers = new Set<() => void>();
let frame = 0;
let last = 0;
/** The clock has just started: there is no frame before to measure from. */
let fresh = false;
let dirty = false;

/** Asks for one more frame. */
export function wake(): void {
  dirty = true;
  if (frame || typeof requestAnimationFrame !== 'function') return;
  fresh = true;
  frame = requestAnimationFrame(loop);
}
function loop(now: number): void {
  // The first frame moves too, so a press is answered in the very next one.
  const dt = fresh ? 0.012 : Math.min(0.034, Math.max(0.001, (now - last) / 1000));
  fresh = false;
  last = now;
  dirty = false;
  for (const spring of [...moving]) spring.step(dt);
  for (const tick of [...tickers]) if (tick(dt, now) === false) tickers.delete(tick);
  for (const draw of [...drawers]) draw();
  frame = moving.size || tickers.size || dirty ? requestAnimationFrame(loop) : 0;
}

/** Called after the springs have moved, only in frames when something moves. Write styles here, never read layout. */
export function onDraw(draw: () => void): () => void {
  drawers.add(draw);
  return () => void drawers.delete(draw);
}
/** Called every frame until it returns false or is taken off. `dt` in seconds. */
export function onTick(tick: (dt: number, now: number) => boolean | void): () => void {
  tickers.add(tick);
  wake();
  return () => void tickers.delete(tick);
}
/** Is anything still on its way? */
export const isMoving = (): boolean => moving.size > 0 || tickers.size > 0;

export class Spring {
  p: number;
  t: number;
  v = 0;
  k: number;
  c: number;

  constructor(at: number, feel: Feel = SPRINGS.pack) {
    this.p = this.t = at;
    this.k = feel.k;
    this.c = feel.c;
  }
  get still(): boolean {
    return !moving.has(this);
  }
  tune(feel: Feel): this {
    this.k = feel.k;
    this.c = feel.c;
    return this;
  }
  /** Goes there. `velocity` is the speed of the finger; without it the present speed goes on. */
  to(target: number, velocity?: number): this {
    this.t = target;
    if (velocity !== undefined) this.v = velocity;
    if (calm()) {
      this.p = target;
      this.v = 0;
      wake();
      return this;
    }
    moving.add(this);
    wake();
    return this;
  }
  /** Is there now: under a finger, or at rest. */
  set(at: number): this {
    this.p = this.t = at;
    this.v = 0;
    moving.delete(this);
    wake();
    return this;
  }
  kick(velocity: number): this {
    if (calm()) return this;
    this.v += velocity;
    moving.add(this);
    wake();
    return this;
  }
  stop(): void {
    moving.delete(this);
  }
  /** Small fixed steps stay stable whatever the frame rate. */
  step(dt: number): void {
    const n = Math.ceil(dt / 0.004);
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * (this.p - this.t) - this.c * this.v) * h;
      this.p += this.v * h;
    }
    const near = Math.max(0.0005, Math.abs(this.t) * 0.0004);
    if (Math.abs(this.p - this.t) < near && Math.abs(this.v) < near * 20) {
      this.p = this.t;
      this.v = 0;
      moving.delete(this);
    }
  }
}

export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
export const lerp = (from: number, to: number, part: number): number => from + (to - from) * part;
/** 0 before `from`, 1 after `to`, soft in between. */
export const smooth = (value: number, from: number, to: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Beyond the end a finger still moves things, less and less. */
export const rubber = (over: number, room = 160): number => (over * room) / (Math.abs(over) + room);
