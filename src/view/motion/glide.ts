/**
 * Everything that arrives BY ITSELF: a tab, a screen, a sheet, a card that springs back when the finger has gone. The whole spring is
 * known from the first moment, so it is written down once, as keyframes of `transform` and `opacity`, and handed to the phone. The phone
 * plays it on its own: a script that is busy building the next screen takes no frame away, and nothing is written while it moves.
 * `Spring` and `onDraw` stay for what lies under a finger.
 *
 *   const go = glide(screen, { from: { x: 390 }, to: { x: 0 }, feel: 'tab' });
 *   await go.finished;                     // true: it stands; false: something took over
 *   const { place, speed } = go.stop();    // a finger takes it: it stays where it is and says how fast it went
 *   glide(screen, { to: { x: 390 } });     // turned around on its way: goes on from there, with the speed it has
 *
 * WebKit hands over only keyframes that run evenly (`linear`) and replace what was there. No `linear(…)` with points, no `steps()`, no
 * adding, and no `delay` of the browser: until it is over the script would be needed again, so waiting is written into the keyframes.
 */
import { handOver } from './lift';
import { calm, clamp, isMoving, SPRINGS, type Feel, type SpringName } from './spring';

export interface Place {
  /** px */
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  /** Degrees. */
  rotate: number;
  opacity: number;
}
/** `scale` is both at once. */
export type Where = Partial<Place> & { scale?: number };
/** Where a thing is and how fast it goes, per second. */
export interface Moment {
  place: Place;
  speed: Place;
}
export interface GlideOptions {
  /** What is left out stays as it is, or goes on to where it was already going. */
  to: Where;
  /** Left out: from where it is now, even in the middle of another glide. */
  from?: Where;
  /** Default `page`. */
  feel?: Feel | SpringName;
  /** Of the finger that has just let go, px/s. Left out: the speed it has, or none for what `from` names. */
  velocity?: Where;
  /** Shorter than `to.opacity`: the goal, or `[from, to]`. The only thing that is played when the phone asks for less motion. */
  opacity?: number | readonly [from: number, to: number];
  /** ms. Something already on its way does not wait. */
  delay?: number;
  /** Writes the place down in another order or unit, always with the same functions: `(at) => \`translateX(${at.x}%)\``. */
  draw?: Draw;
}
export interface Glide {
  /** True when it has arrived, false when something took over. Never fails. */
  readonly finished: Promise<boolean>;
  /** Where it is at this moment. From the formula and the clock: no style and no layout is read. */
  at(): Moment;
  /** Stays where it is now, and says where that is and how fast it went. */
  stop(): Moment;
  /** Is there at once. */
  jump(): void;
}

type Any = HTMLElement | SVGElement;
type Draw = (at: Place) => string;
const KEYS = ['x', 'y', 'scaleX', 'scaleY', 'rotate', 'opacity'] as const satisfies readonly (keyof Place)[];
const HOME: Place = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotate: 0, opacity: 1 };
const STILL: Place = { x: 0, y: 0, scaleX: 0, scaleY: 0, rotate: 0, opacity: 0 };
/** What the eye does not see: a third of a point, as much at the edge of a whole screen, a hair of a turn. */
const FINE: Place = { x: 0.33, y: 0.33, scaleX: 0.0008, scaleY: 0.0008, rotate: 0.08, opacity: 0.008 };

/** With less motion: how long a thing only comes up or goes, ms. */
const FADE_MS = 160;
/** Two keyframes are never closer and never farther apart, s. */
const NEAR = 1 / 120;
const FAR = 0.09;
/** No journey is longer, s. */
const LONGEST = 4;
/** The phone has not said that it is over, because the thing is out of sight: it is over, ms. */
const LATE_MS = 250;

/** A spring of mass 1, `off` from its goal and going `v`: the same after `t` seconds. */
export function springAt({ k, c }: Feel, off: number, v: number, t: number): readonly [off: number, v: number] {
  const z = c / 2;
  const d = k - z * z;
  const fade = Math.exp(-z * t);
  if (Math.abs(d) < 1e-6 * k) {
    const b = v + z * off;
    return [(off + b * t) * fade, (b - z * (off + b * t)) * fade];
  }
  if (d > 0) {
    const w = Math.sqrt(d);
    const b = (v + z * off) / w;
    const [sin, cos] = [Math.sin(w * t), Math.cos(w * t)];
    return [(off * cos + b * sin) * fade, ((b * w - z * off) * cos - (off * w + z * b) * sin) * fade];
  }
  const w = Math.sqrt(-d);
  const [slow, fast] = [w - z, -w - z];
  const a = (v - fast * off) / (slow - fast);
  const [p, q] = [a * Math.exp(slow * t), (off - a) * Math.exp(fast * t)];
  return [p + q, slow * p + fast * q];
}

interface Path {
  from: Place;
  to: Place;
  v: Place;
  feel: Feel;
  /** What really moves. */
  keys: readonly (keyof Place)[];
}
function along({ from, to, v, feel, keys }: Path, t: number): Moment {
  const place = { ...to };
  const speed = { ...STILL };
  for (const key of keys) {
    const [off, now] = springAt(feel, from[key] - to[key], v[key], t);
    place[key] += off;
    speed[key] = now;
  }
  return { place, speed };
}
/** From when on nobody sees it move, s. */
function restOf(path: Path): number {
  const { from, to, v, feel, keys } = path;
  const z = feel.c / 2;
  const slow = z - Math.sqrt(Math.max(0, z * z - feel.k));
  let end = NEAR * 2;
  for (const key of keys) end = Math.max(end, Math.log(1 + (4 * (Math.abs(from[key] - to[key]) + Math.abs(v[key]) / z)) / FINE[key]) / slow);
  end = Math.min(end, LONGEST);
  // That was a bound from above: back to the last moment that still shows.
  const shows = (t: number): boolean => {
    const { place, speed } = along(path, t);
    return keys.some((key) => Math.abs(place[key] - to[key]) + Math.abs(speed[key]) * 0.03 > FINE[key]);
  };
  while (end > NEAR * 2 && !shows(end - NEAR)) end -= NEAR;
  return end;
}
/**
 * Moments between which a straight line is as good as the curve: close together where it bends, far apart in the tail. A chord leaves
 * its arc by a·h²/8, so the step follows from the acceleration.
 */
function momentsOf(path: Path): number[] {
  const { to, feel, keys } = path;
  const step = (t: number): number => {
    const { place, speed } = along(path, t);
    let h = FAR;
    for (const key of keys) h = Math.min(h, Math.sqrt((8 * FINE[key]) / (Math.abs(feel.k * (place[key] - to[key]) + feel.c * speed[key]) + 1e-9)));
    return Math.max(NEAR, h);
  };
  const end = restOf(path);
  const times = [0];
  for (let t = 0; ; times.push(t)) {
    const h = step(t);
    t += Math.min(h, step(t + h));
    if (t > end - NEAR) break;
  }
  return [...times, end];
}

const round = (value: number, digits: number): number => Number(value.toFixed(digits));
const shown = (opacity: number): number => round(clamp(opacity, 0, 1), 3);
/** Flat on purpose: `translate3d` would keep a layer for good. */
const spell = (at: Place, turns: boolean, sizes: boolean): string =>
  `translate(${round(at.x, 2)}px, ${round(at.y, 2)}px)${turns ? ` rotate(${round(at.rotate, 3)}deg)` : ''}${sizes ? ` scale(${round(at.scaleX, 5)}, ${round(at.scaleY, 5)})` : ''}`;
const turned = (at: Place): boolean => at.rotate !== 0;
const sized = (at: Place): boolean => at.scaleX !== 1 || at.scaleY !== 1;

/** Where a thing was put and where it was going, as long as nobody else has written its style since. */
const left = new WeakMap<Any, { place: Place; goal: Place; css: string; draw: Draw | undefined }>();
/** Its ordinary style. `none` at home: even a transform that does nothing holds everything `fixed` inside. */
function put(el: Any, place: Place, goal: Place, draw: Draw | undefined, light: boolean): void {
  el.style.transform = draw ? draw(place) : place.x || place.y || turned(place) || sized(place) ? spell(place, turned(place), sized(place)) : 'none';
  if (light) el.style.opacity = String(shown(place.opacity));
  left.set(el, { place, goal, css: el.style.transform, draw });
}
/** Where it stands. Read from what is written on the thing itself, never measured. */
function standing(el: Any): { place: Place; goal: Place; draw: Draw | undefined } {
  const kept = left.get(el);
  const { transform, opacity: seen } = el.style;
  // Caught half transparent and let go: it still has to come up.
  const same = kept !== undefined && seen === String(shown(kept.place.opacity));
  const opacity = same ? kept.place.opacity : seen === '' ? 1 : Number(seen);
  const bound = same ? kept.goal.opacity : opacity;
  if (kept?.css === transform) return { place: { ...kept.place, opacity }, goal: { ...kept.goal, opacity: bound }, draw: kept.draw };
  let place = { ...HOME, opacity };
  if (transform && transform !== 'none') {
    try {
      const { a, b, c, d, e, f } = new DOMMatrix(transform);
      const scaleX = Math.hypot(a, b) || 1e-5;
      place = { x: e, y: f, scaleX, scaleY: (a * d - b * c) / scaleX, rotate: (Math.atan2(b, a) * 180) / Math.PI, opacity };
    } catch {
      // Percents and the like: only who wrote them knows, and says it in `from`.
    }
  }
  return { place, goal: { ...place, opacity: bound }, draw: undefined };
}
const told = (where: Where | undefined, key: keyof Place): number | undefined => where?.[key] ?? (key === 'scaleX' || key === 'scaleY' ? where?.scale : undefined);
const fill = (of: (key: keyof Place) => number): Place =>
  ({ x: of('x'), y: of('y'), scaleX: of('scaleX'), scaleY: of('scaleY'), rotate: of('rotate'), opacity: of('opacity') });

/**
 * The time of the page, now. Inside a handler `currentTime` may be as old as the last frame, and after a busy moment that is far behind
 * what the phone has already shown. Both count from the same zero; a clock that a test has changed does not.
 */
function clock(): number {
  const frame = Number(document.timeline.currentTime ?? 0);
  const now = performance.now();
  return now > frame && now < frame + LONGEST * 1000 ? now : frame;
}

interface Run extends Glide {
  readonly goal: Place;
  readonly draw: Draw | undefined;
  /** Has the phone begun to show it? */
  readonly begun: boolean;
  /** Something else moves the thing from now on. */
  give(): void;
}
const running = new Map<Any, Run>();

/** Sends `el` to `to` on a spring. Whatever glide was moving it lets go, without a jump in place or in speed. */
export function glide(el: Any, { to, from, feel = 'page', velocity, opacity, delay = 0, draw: own }: GlideOptions): Glide {
  const before = running.get(el);
  const now = clock();
  const was = before ? { ...before.at(), goal: before.goal, draw: before.draw } : { ...standing(el), speed: STILL };
  const draw = own ?? was.draw;
  const [first, last] = typeof opacity === 'object' ? opacity : [undefined, opacity];
  const begin: Where | undefined = first === undefined ? from : { ...from, opacity: first };
  const aim: Where = last === undefined ? to : { ...to, opacity: last };
  const less = calm();
  const start = fill((key) => told(begin, key) ?? was.place[key]);
  const goal = fill((key) => told(aim, key) ?? was.goal[key]);
  const v = less ? STILL : fill((key) => told(velocity, key) ?? (told(begin, key) === undefined ? was.speed[key] : 0));
  const keys = KEYS.filter((key) => start[key] !== goal[key] || v[key] !== 0);
  const fades = keys.includes('opacity');
  // It may have waited almost unseen, and now it only has to travel.
  const light = fades || was.place.opacity !== goal.opacity;
  const moves = !less && keys.some((key) => key !== 'opacity');
  const path: Path = { from: start, to: goal, v, feel: typeof feel === 'string' ? SPRINGS[feel] : feel, keys };
  const wait = before ? 0 : delay;

  /* What the phone is given. */
  const turns = turned(start) || turned(goal) || v.rotate !== 0;
  const sizes = sized(start) || sized(goal) || v.scaleX !== 0 || v.scaleY !== 0;
  const picture = (place: Place): Keyframe => ({
    ...(moves && { transform: draw ? draw(place) : spell(place, turns, sizes) }),
    ...(fades && { opacity: shown(place.opacity) }),
  });
  const times = less ? [0, FADE_MS / 1000] : moves || fades ? momentsOf(path) : [0];
  const ms = wait + times.at(-1)! * 1000;
  const frames = times.map((t, i): Keyframe => ({ ...picture(i === times.length - 1 ? goal : i ? along(path, t).place : start), offset: Math.min(1, (wait + t * 1000) / ms) }));
  if (wait) frames.unshift({ ...picture(start), offset: 0 });

  let player: Animation | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Where it was left, once this is over. */
  let end: Moment | null = null;
  let say: (arrived: boolean) => void = () => undefined;
  const finished = new Promise<boolean>((resolve) => (say = resolve));

  const at = (): Moment => {
    if (end || !player) return end ?? { place: goal, speed: STILL };
    const passed = player.startTime === null ? Number(player.currentTime ?? 0) : clock() - Number(player.startTime);
    if (passed >= ms) return { place: goal, speed: STILL };
    if (less) return { place: { ...goal, opacity: start.opacity + (goal.opacity - start.opacity) * clamp((passed - wait) / FADE_MS, 0, 1) }, speed: STILL };
    return passed <= wait ? { place: start, speed: v } : along(path, (passed - wait) / 1000);
  };
  const close = (moment: Moment, arrived: boolean): void => {
    end = moment;
    clearTimeout(timer);
    if (player) {
      player.onfinish = null;
      player.cancel();
    }
    if (running.get(el) === run) running.delete(el);
    if (!running.has(el)) lower(el);
    say(arrived);
    settled();
  };
  const run: Run = {
    finished,
    goal,
    draw,
    get begun() {
      return player !== null && player.startTime !== null;
    },
    at,
    stop() {
      if (end) return end;
      const here = at();
      put(el, here.place, goal, draw, light);
      close({ place: here.place, speed: STILL }, false);
      return here;
    },
    jump: () => void (end || close({ place: goal, speed: STILL }, true)),
    give: () => close(at(), false),
  };

  // From now on its ordinary style is the goal: when the keyframes are over there is nothing left to write and nothing to hold.
  put(el, goal, goal, draw, light);
  hold(el);
  if ((moves || fades) && typeof el.animate === 'function') {
    player = el.animate(frames, { duration: ms, easing: 'linear' });
    // Turned around on its way, it counts from the moment that was read. From a standstill it waits for its first picture.
    if (before?.begun) player.startTime = now;
    player.onfinish = run.jump;
    timer = setTimeout(run.jump, ms + LATE_MS);
    running.set(el, run);
  }
  before?.give();
  if (!player) run.jump();
  return run;
}

/* ── around the movement ── */

/** So long a thing that has been made ready keeps its own layer, if nothing moves it after all, ms. */
const KEEP_MS = 1_500;
/** So long work waits for a spring under a finger, ms. A glide is always waited for. */
const PATIENCE_MS = 1_200;
/** Frames do not come (the phone is asleep, the page is hidden): nobody waits longer, ms. */
const SILENT_MS = 150;

/** What was taken onto a layer of its own before it moves, and what puts it back. */
const lifted = new Map<Any, ReturnType<typeof setTimeout> | undefined>();
function lower(el: Any): void {
  if (!lifted.has(el)) return;
  clearTimeout(lifted.get(el));
  lifted.delete(el);
  el.style.willChange = '';
}
/** It moves now: a layer made by `ready`, or by `move` under a finger, stays until it stands. */
function hold(el: Any): void {
  if (!handOver(el) && !lifted.has(el)) return;
  clearTimeout(lifted.get(el));
  lifted.set(el, undefined);
}

let painting = 0;
/**
 * Paint, then move. The thing is in the document, in its own place and on top, too pale to be seen: off the glass the phone may not paint
 * it at all. The promise is kept when it has been painted on a layer of its own. Until then only the finger is answered: the menu, the
 * pressed card.
 *
 *   screen.style.opacity = '0.01';
 *   if (await ready(screen)) glide(screen, { from: { x: 390, opacity: 1 }, to: { x: 0, opacity: 1 }, feel: 'tab' });
 *
 * False: it has left the document in the meantime.
 */
export function ready(el: Any): Promise<boolean> {
  if (!running.has(el)) {
    lower(el);
    el.style.willChange = 'transform, opacity';
    lifted.set(el, setTimeout(() => lower(el), KEEP_MS));
  }
  painting += 1;
  return new Promise((resolve) => {
    let painted = 0;
    let silent = 0;
    const done = (): void => {
      if (painted < 0) return;
      painted = -1;
      clearInterval(timer);
      painting -= 1;
      resolve(el.isConnected);
      settled();
    };
    // The second frame comes only when the first one has been handed over.
    const look = (): void => {
      if (painted < 0) return;
      if (el.isConnected) silent = 0;
      painted = el.isConnected ? painted + 1 : 0;
      if (painted === 2) done();
      else requestAnimationFrame(look);
    };
    const timer = setInterval(() => ++silent > 2 && done(), SILENT_MS);
    requestAnimationFrame(look);
  });
}

const later: (() => void)[] = [];
let asked: ReturnType<typeof setTimeout> | undefined;
let since = 0;
/**
 * Heavy work that can wait until everything stands: more rows, a map, pictures further down, reading and counting. One at a time, so a
 * finger gets in between. Returns the way to call it off: `useEffect(() => afterMotion(() => setMore(true)), [])`.
 */
export function afterMotion(work: () => void): () => void {
  const mine = (): void => work();
  if (!later.length) since = performance.now();
  later.push(mine);
  ask();
  return () => {
    const i = later.indexOf(mine);
    if (i >= 0) later.splice(i, 1);
  };
}
function ask(ms = 0): void {
  asked ??= setTimeout(turn, ms);
}
function turn(): void {
  asked = undefined;
  // `settled` asks again.
  if (!later.length || running.size || painting) return;
  if (isMoving() && performance.now() - since < PATIENCE_MS) return ask(50);
  try {
    later.shift()?.();
  } finally {
    if (later.length) ask();
  }
}
function settled(): void {
  if (later.length && !running.size && !painting) ask();
}
